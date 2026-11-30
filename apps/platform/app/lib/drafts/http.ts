import "server-only";
import { APIError } from "@basis/schema/api";
import { renderErrorPage } from "@basis/schema/error-page";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { noStore } from "../auth/http";

export function draftError(error: unknown, html = false) {
  const failure = error instanceof APIError ? error : error instanceof ZodError || error instanceof SyntaxError
    ? new APIError("invalid_draft", "Please check the draft fields and try again.", 400)
    : new APIError("internal_server_error", "The draft could not be loaded or saved. Please try again.", 500);
  return noStore(html
    ? new NextResponse(renderErrorPage(failure.toJSON()), { status: failure.status, headers: { "Content-Type": "text/html; charset=utf-8" } })
    : NextResponse.json(failure.toJSON(), { status: failure.status }));
}
