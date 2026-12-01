import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "../../../lib/auth/config";
import { authError, noStore } from "../../../lib/auth/http";
import { profilePicture } from "../../../lib/auth/picture";
import { invalidToken } from "../../../lib/auth/provider";
import { pictureUser } from "../../../lib/auth/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await pictureUser(request.cookies.get(cookieSettings().session)?.value);
    if (!user) throw invalidToken();
    const { bytes, type } = await profilePicture(user);
    return noStore(new NextResponse(bytes, {
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff" },
    }));
  } catch (error) {
    return authError(error, request);
  }
}
