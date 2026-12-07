import { APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "../../../lib/auth/config";
import { authError, noStore, requireSameOrigin } from "../../../lib/auth/http";
import { endSession } from "../../../lib/auth/session";

export const runtime = "nodejs";

function clearCookies(response: NextResponse) {
  const cookies = cookieSettings();
  response.cookies.set(cookies.session, "", { ...cookies.options, maxAge: 0 });
  response.cookies.set(cookies.login, "", { ...cookies.options, maxAge: 0 });
  return response;
}

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const cookies = cookieSettings();
    await endSession(request.cookies.get(cookies.session)?.value);
    return clearCookies(noStore(NextResponse.json(new APIResponse({ authenticated: false }).toJSON())));
  } catch (error) {
    // Clear the browser cookies even when the server-side session is already gone.
    return clearCookies(authError(error, request));
  }
}
