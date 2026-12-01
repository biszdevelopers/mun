import { NextRequest, NextResponse } from "next/server";
import { appOrigin, cookieSettings, SESSION_SECONDS } from "../../../lib/auth/config";
import { authError, noStore } from "../../../lib/auth/http";
import { completeLogin } from "../../../lib/auth/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const cookies = cookieSettings();
  let response: NextResponse;
  try {
    const cookie = await completeLogin(
      request.cookies.get(cookies.login)?.value,
      new URL(request.url),
      request.cookies.get(cookies.session)?.value,
    );
    response = noStore(NextResponse.redirect(`${appOrigin()}/overview`, 303));
    response.cookies.set(cookies.session, cookie, { ...cookies.options, maxAge: SESSION_SECONDS });
  } catch (error) {
    response = authError(error, request);
  }
  response.cookies.set(cookies.login, "", { ...cookies.options, maxAge: 0 });
  return response;
}
