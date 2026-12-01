import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie } from "@/app/lib/drafts/guest";
import { draftError } from "@/app/lib/drafts/http";
import { undoSubmission } from "@/app/lib/drafts/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const origin = requireSameOrigin(request);
    const { id } = await params;
    await undoSubmission(id, request.cookies.get(guestCookie().name)?.value, request.cookies.get(cookieSettings().session)?.value);
    return noStore(NextResponse.redirect(new URL(`/applications/${id}`, origin), 303));
  } catch (error) { return draftError(error, true, request); }
}
