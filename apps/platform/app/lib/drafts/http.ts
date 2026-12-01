import "server-only";
import { APIError } from "@basis/schema/api";
import { renderErrorPage } from "@basis/schema/error-page";
import { logServerError } from "@biszmun/storage/logging";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { noStore } from "../auth/http";

export function draftError(error: unknown, html = false, request?: Request) {
  const failure = error instanceof APIError ? error : error instanceof ZodError || error instanceof SyntaxError
    ? new APIError("invalid_draft", "Please check the draft fields and try again.", 400)
    : new APIError("internal_server_error", "The draft could not be loaded or saved. Please try again.", 500);
  logServerError(error, {
    app: "platform", status: failure.status, errorCode: failure.error,
    method: request?.method, path: request ? new URL(request.url).pathname : undefined,
  });
  return noStore(html
    ? new NextResponse(renderErrorPage(failure.toJSON()), { status: failure.status, headers: { "Content-Type": "text/html; charset=utf-8" } })
    : NextResponse.json(failure.toJSON(), { status: failure.status }));
}
