import { APIError, APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie, guestId } from "@/app/lib/drafts/guest";
import { draftError } from "@/app/lib/drafts/http";
import { readDraft, saveDraft } from "@/app/lib/drafts/store";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const cookie = guestCookie();
    const token = request.cookies.get(cookie.name)?.value;
    const data = await readDraft(id, token, request.cookies.get(cookieSettings().session)?.value);
    const response = noStore(NextResponse.json(new APIResponse(data).toJSON()));
    if (token && await guestId(token)) response.cookies.set(cookie.name, token, cookie.options);
    return response;
  } catch (error) { return draftError(error, false, request); }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    requireSameOrigin(request);
    const { id } = await params;
    const text = await request.text();
    if (Buffer.byteLength(text) > 256 * 1024) throw new APIError("draft_too_large", "This draft update is too large.", 413);
    const cookie = guestCookie();
    const token = request.cookies.get(cookie.name)?.value;
    const result = await saveDraft(id, token, JSON.parse(text), request.cookies.get(cookieSettings().session)?.value);
    const response = noStore(NextResponse.json(new APIResponse(result).toJSON()));
    if (token && await guestId(token)) response.cookies.set(cookie.name, token, cookie.options);
    return response;
  } catch (error) { return draftError(error, false, request); }
}
