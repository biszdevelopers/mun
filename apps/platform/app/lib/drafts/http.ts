import "server-only";
import { APIError } from "@basis/schema/api";
import { renderErrorPage } from "@basis/schema/error-page";
import { logServerError } from "@biszmun/storage/logging";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { noStore } from "../auth/http";
import { guestCookie } from "./guest";

export async function readBody(request: Request, maxBytes: number) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new APIError("unsupported_media_type", "Send an application/json body.", 415);
  }
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maxBytes) {
    throw new APIError("payload_too_large", "Request body is too large.", 413);
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new APIError("payload_too_large", "Request body is too large.", 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString("utf8");
}

export function draftError(error: unknown, html = false, request?: Request) {
  // A second zod copy can live across the @basis/schema boundary, so instanceof is not reliable.
  const isZodError = error instanceof ZodError || (error as { name?: string } | null)?.name === "ZodError";
  const failure = error instanceof APIError ? error : isZodError || error instanceof SyntaxError
    ? new APIError("invalid_draft", "Please check the draft fields and try again.", 400)
    : new APIError("internal_server_error", "The draft could not be loaded or saved. Please try again.", 500);
  logServerError(error, {
    app: "platform", status: failure.status, errorCode: failure.error,
    method: request?.method, path: request ? new URL(request.url).pathname : undefined,
  });
  const response = noStore(html
    ? new NextResponse(renderErrorPage(failure.toJSON()), { status: failure.status, headers: { "Content-Type": "text/html; charset=utf-8" } })
    : NextResponse.json(failure.toJSON(), { status: failure.status }));
  if (failure.status === 401 && failure.error === "guest_session_expired") {
    const cookie = guestCookie();
    response.cookies.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
  }
  return response;
}
