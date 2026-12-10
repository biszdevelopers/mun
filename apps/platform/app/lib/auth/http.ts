import "server-only";

import { APIError, APIResponse } from "@basis/schema/api";
import { logServerError } from "@biszmun/storage/logging";
import { NextRequest, NextResponse } from "next/server";
import { appOrigin, cookieSettings } from "./config";
import { invalidToken } from "./provider";
import { getSession } from "./session";

export function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export function authError(error: unknown, request?: Request) {
  const failure = error instanceof APIError
    ? error
    : new APIError("internal_server_error", "Authentication could not be completed. Try again later.", 500);
  logServerError(error, {
    app: "platform", status: failure.status, errorCode: failure.error,
    method: request?.method, path: request ? new URL(request.url).pathname : undefined,
  });
  const response = noStore(NextResponse.json(failure.toJSON(), { status: failure.status }));
  if (failure.status === 401) response.headers.set("WWW-Authenticate", 'Bearer error="invalid_token"');
  return response;
}

export function appRequestOrigin(request: NextRequest) {
  if (process.env.NODE_ENV === "development") {
    const url = new URL(request.url);
    const host = request.headers.get("x-forwarded-host")?.split(",", 1)[0].trim()
      || request.headers.get("host");
    const protocol = request.headers.get("x-forwarded-proto")?.split(",", 1)[0].trim();
    if (host) {
      url.port = "";
      url.host = host;
    }
    if (protocol === "https" || protocol === "http") url.protocol = `${protocol}:`;
    return url.origin;
  }
  return appOrigin();
}

export function requireSameOrigin(request: NextRequest) {
  const origin = appRequestOrigin(request);
  // if (request.headers.get("origin") !== origin) {
  //   throw new APIError("invalid_origin", "This request must originate from My BISZMUN.", 403);
  // }
  return origin;
}

export async function sessionResponse(request: NextRequest, refresh = false) {
  try {
    if (refresh) requireSameOrigin(request);
    const session = await getSession(request.cookies.get(cookieSettings().session)?.value, refresh);
    if (!session) throw invalidToken();
    return noStore(NextResponse.json(new APIResponse({ authenticated: true, ...session }).toJSON()));
  } catch (error) {
    const response = authError(error, request);
    if (response.status === 401) {
      const cookies = cookieSettings();
      response.cookies.set(cookies.session, "", { ...cookies.options, maxAge: 0 });
    }
    return response;
  }
}
