import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "@/app/lib/auth/config";
import { canFillApplication } from "@/app/lib/applications/eligibility";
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
    const result = await startDraft(id, request.cookies.get(cookie.name)?.value, request.cookies.get(cookieSettings().session)?.value);
    const response = noStore(new NextResponse(null, { status: 302, headers: { Location: `/forms/${id}/fill` } }));
    response.cookies.set(cookie.name, result.token, cookie.options);
    return response;
  } catch (error) { return draftError(error, true, request); }
}

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const form = await requireApplication(id);
    const allowed = await canFillApplication(form, request.cookies.get(cookieSettings().session)?.value);
    const draft = allowed ? await findDraft(id, request.cookies.get(guestCookie().name)?.value, request.cookies.get(cookieSettings().session)?.value) : null;
    return noStore(new NextResponse(null, { status: 302, headers: { Location: `/forms/${id}${draft ? "/fill" : ""}` } }));
  } catch (error) { return draftError(error, true, request); }
}
