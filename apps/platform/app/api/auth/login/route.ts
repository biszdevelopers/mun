import { NextRequest, NextResponse } from "next/server";
import { cookieSettings, LOGIN_SECONDS } from "../../../lib/auth/config";
import { authError, noStore } from "../../../lib/auth/http";
import { startLogin } from "../../../lib/auth/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { id, url } = await startLogin();
    const cookies = cookieSettings();
    const response = noStore(NextResponse.redirect(url, 302));
    response.cookies.set(cookies.login, id, { ...cookies.options, maxAge: LOGIN_SECONDS });
    return response;
  } catch (error) {
    return authError(error, request);
  }
}
