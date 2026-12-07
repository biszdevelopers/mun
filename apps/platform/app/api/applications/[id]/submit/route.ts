import { APIError, APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie, guestId } from "@/app/lib/drafts/guest";
import { draftError, readBody } from "@/app/lib/drafts/http";
import { submitDraft } from "@/app/lib/drafts/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request);
    const { id } = await params;
    const body = JSON.parse(await readBody(request, 4096));
    if (body?.confirm !== true) {
      throw new APIError("confirmation_required", "Confirm submission on the application overview before submitting.", 400);
    }
    const cookie = guestCookie();
    const token = request.cookies.get(cookie.name)?.value;
    const draft = await submitDraft(id, token, request.cookies.get(cookieSettings().session)?.value);
    const response = noStore(NextResponse.json(new APIResponse({ draft }).toJSON()));
    if (token && await guestId(token)) response.cookies.set(cookie.name, token, cookie.options);
    return response;
  } catch (error) { return draftError(error, false, request); }
}
