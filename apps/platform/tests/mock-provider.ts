import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export const clientId = "test-mun-client";
export const clientSecret = "test-client-secret-not-a-real-credential";
export const resource = "urn:basis:api:mun";
export const scopes = "openid profile email offline_access mun.access";
export const profilePng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII=", "base64");

export type Variant = "valid" | "nonce" | "signature" | "issuer" | "audience" | "type" | "client" |
  "scope" | "subject" | "hash" | "expired" | "near-expiry" | "permissions";

export async function mockProvider() {
  const signing = await generateKeyPair("RS256");
  const other = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(signing.publicKey), kid: "test-key", alg: "RS256", use: "sig" };
  const codes = new Map<string, { nonce: string; challenge: string; variant: Variant }>();
  const refreshTokens = new Map<string, string>();
  const state = {
    subject: "user-1",
    picture: undefined as string | undefined, pictureRequests: 0,
    issuer: "", exchanges: 0, refreshes: 0, failRefresh: false, rejectRefresh: false,
    refreshDelay: 0, shortRefresh: false, revoked: [] as string[], issuedRefreshTokens: [] as string[],
  };

  async function issue(nonce?: string, variant: Variant = "valid") {
    const now = Math.floor(Date.now() / 1000);
    const payload: Record<string, unknown> = {
      client_id: variant === "client" ? "other-client" : clientId,
      scope: variant === "scope" ? "openid profile" : scopes,
      gty: nonce ? "authorization_code" : "refresh_token",
      ...(variant === "permissions" ? {} : { permissions: ["mun.participant"] }),
    };
    const access = await new SignJWT(payload)
      .setProtectedHeader({ alg: "RS256", typ: variant === "type" ? "JWT" : "at+jwt", kid: "test-key" })
      .setIssuer(variant === "issuer" ? "https://other-provider.example" : state.issuer)
      .setAudience(variant === "audience" ? "urn:other:resource" : resource)
      .setSubject(variant === "subject" ? "other-user" : state.subject)
      .setJti(randomUUID())
      .setIssuedAt(now)
      .setExpirationTime(now + (variant === "expired" ? -30 :
        variant === "near-expiry" || !nonce && state.shortRefresh ? 15 : 600))
      .sign(signing.privateKey);
    const refresh = `refresh-${randomUUID()}`;
    refreshTokens.set(refresh, state.subject);
    state.issuedRefreshTokens.push(refresh);
    let idToken;
    if (nonce) {
      idToken = await new SignJWT({
        nonce: variant === "nonce" ? "wrong-nonce" : nonce,
        name: "Casey Delegate", email: "casey@example.test",
        picture: state.picture || `${state.issuer}/api/picture/user-1`,
        at_hash: variant === "hash" ? "incorrect" : createHash("sha256").update(access).digest().subarray(0, 16).toString("base64url"),
      }).setProtectedHeader({ alg: "RS256", typ: "JWT", kid: "test-key" })
        .setIssuer(state.issuer).setAudience(clientId).setSubject(state.subject)
        .setIssuedAt(now).setExpirationTime(now + 600)
        .sign(variant === "signature" ? other.privateKey : signing.privateKey);
    }
    return { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 600, scope: scopes, ...(idToken ? { id_token: idToken } : {}) };
  }

  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    try {
      if (request.url === "/.well-known/openid-configuration") {
        reply(200, {
          issuer: state.issuer, authorization_endpoint: `${state.issuer}/authorize`,
          token_endpoint: `${state.issuer}/token`, jwks_uri: `${state.issuer}/jwks`,
          revocation_endpoint: `${state.issuer}/revoke`, response_types_supported: ["code"],
          subject_types_supported: ["public"], id_token_signing_alg_values_supported: ["RS256"],
          token_endpoint_auth_methods_supported: ["client_secret_basic"], code_challenge_methods_supported: ["S256"],
        });
        return;
      }
      if (request.url === "/jwks") { reply(200, { keys: [jwk] }); return; }
      if (request.url === "/api/picture/user-1") {
        state.pictureRequests++;
        response.writeHead(200, { "Content-Type": "image/png", "Cross-Origin-Resource-Policy": "same-site" });
        response.end(profilePng);
        return;
      }
      const authorization = request.headers.authorization || "";
      const basic = Buffer.from(authorization.slice(6), "base64").toString("utf8");
      const separator = basic.indexOf(":");
      const decode = (value: string) => decodeURIComponent(value.replace(/\+/g, " "));
      if (!authorization.startsWith("Basic ") || separator < 0 ||
          decode(basic.slice(0, separator)) !== clientId || decode(basic.slice(separator + 1)) !== clientSecret) {
        reply(401, { error: "invalid_client" }); return;
      }
      let text = "";
      for await (const chunk of request) text += chunk;
      const form = new URLSearchParams(text);
      if (request.url === "/revoke") {
        state.revoked.push(form.get("token")!);
        refreshTokens.delete(form.get("token")!);
        reply(200, {});
      } else if (form.get("grant_type") === "authorization_code") {
        state.exchanges++;
        const code = form.get("code")!;
        const grant = codes.get(code);
        codes.delete(code);
        const challenge = createHash("sha256").update(form.get("code_verifier") || "").digest("base64url");
        if (!grant || grant.challenge !== challenge) { reply(400, { error: "invalid_grant" }); return; }
        reply(200, await issue(grant.nonce, grant.variant));
      } else if (form.get("grant_type") === "refresh_token") {
        state.refreshes++;
        if (state.refreshDelay) await new Promise((resolve) => setTimeout(resolve, state.refreshDelay));
        if (state.failRefresh) { reply(503, { error: "temporarily_unavailable" }); return; }
        const token = form.get("refresh_token")!;
        if (state.rejectRefresh || !refreshTokens.delete(token)) { reply(400, { error: "invalid_grant" }); return; }
        reply(200, await issue());
      } else reply(400, { error: "invalid_request" });
    } catch { reply(500, { error: "mock_failure" }); }
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
  state.issuer = `http://localhost:${(server.address() as { port: number }).port}`;
  return {
    state,
    authorize(url: URL, variant: Variant = "valid") {
      const code = randomUUID();
      codes.set(code, { nonce: url.searchParams.get("nonce")!, challenge: url.searchParams.get("code_challenge")!, variant });
      return code;
    },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
