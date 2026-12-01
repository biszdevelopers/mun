import { APIError, APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie } from "@/app/lib/drafts/guest";
import { draftError } from "@/app/lib/drafts/http";
import { submitDraft } from "@/app/lib/drafts/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await params;
    const body = await request.json();
    if (body?.confirm !== true) {
      throw new APIError("confirmation_required", "Confirm submission on the application overview before submitting.", 400);
    }
    const draft = await submitDraft(id, request.cookies.get(guestCookie().name)?.value, request.cookies.get(cookieSettings().session)?.value);
    return noStore(NextResponse.json(new APIResponse({ draft }).toJSON()));
  } catch (error) { return draftError(error, false, request); }
}
