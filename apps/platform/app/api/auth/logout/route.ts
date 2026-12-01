import { APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "../../../lib/auth/config";
import { authError, noStore, requireSameOrigin } from "../../../lib/auth/http";
import { endSession } from "../../../lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    requireSameOrigin(request);
    const cookies = cookieSettings();
    await endSession(request.cookies.get(cookies.session)?.value);
    const response = noStore(NextResponse.json(new APIResponse({ authenticated: false }).toJSON()));
    response.cookies.set(cookies.session, "", { ...cookies.options, maxAge: 0 });
    response.cookies.set(cookies.login, "", { ...cookies.options, maxAge: 0 });
    return response;
  } catch (error) {
    return authError(error, request);
  }
}
