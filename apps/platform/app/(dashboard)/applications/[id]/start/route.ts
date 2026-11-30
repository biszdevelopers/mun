import { NextRequest, NextResponse } from "next/server";
import { appOrigin } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie } from "@/app/lib/drafts/guest";
import { draftError } from "@/app/lib/drafts/http";
import { findDraft, requireApplication, startDraft } from "@/app/lib/drafts/store";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  try {
    requireSameOrigin(request);
    const { id } = await params;
    const cookie = guestCookie();
    const result = await startDraft(id, request.cookies.get(cookie.name)?.value);
    const response = noStore(NextResponse.redirect(new URL(`/applications/${id}/fill`, appOrigin()), 302));
    response.cookies.set(cookie.name, result.token, cookie.options);
    return response;
  } catch (error) { return draftError(error, true); }
}

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    await requireApplication(id);
    const draft = await findDraft(id, request.cookies.get(guestCookie().name)?.value);
    return noStore(NextResponse.redirect(new URL(`/applications/${id}${draft ? "/fill" : ""}`, appOrigin()), 302));
  } catch (error) { return draftError(error, true); }
}
