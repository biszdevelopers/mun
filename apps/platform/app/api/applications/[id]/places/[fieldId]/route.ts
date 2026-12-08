import { createHash } from "node:crypto";
import { APIError, APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie, guestId } from "@/app/lib/drafts/guest";
import { draftError, readBody } from "@/app/lib/drafts/http";
import { readDraft, requireApplication } from "@/app/lib/drafts/store";
import { searchPlaces } from "@/app/lib/applications/places";

export const runtime = "nodejs";

const buckets = new Map<string, number[]>();
// shortcut: per-process limiter, replace with a shared store when running many instances.
function rateLimited(key: string) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter(time => now - time < 60_000);
  if (hits.length >= 120) { buckets.set(key, hits); return true; }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 10_000) {
    for (const [entry, times] of buckets) if (!times.length || now - times[times.length - 1] > 60_000) buckets.delete(entry);
  }
  return false;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; fieldId: string }> }) {
  try {
    requireSameOrigin(request);
    const identity = request.cookies.get(guestCookie().name)?.value ?? request.cookies.get(cookieSettings().session)?.value ?? "anonymous";
    if (rateLimited(createHash("sha256").update(identity).digest("hex"))) {
      throw new APIError("rate_limited", "Too many location searches. Try again shortly.", 429);
    }
    const { id, fieldId } = await params;
    const form = await requireApplication(id);
    const field = form.questions.find(question => question.id === fieldId && question.component === "MappedInput");
    if (!field) throw new APIError("not_found", "This location field could not be found.", 404);
    const draft = await readDraft(id, request.cookies.get(guestCookie().name)?.value, request.cookies.get(cookieSettings().session)?.value);
    if (draft.readOnly) throw new APIError("application_read_only", "This application is read-only.", 403);
    const { query } = z.object({ query: z.string().trim().min(1).max(200) }).parse(JSON.parse(await readBody(request, 4096)));
    const suggestions = await searchPlaces(query, field.placeTypes);
    const cookie = guestCookie();
    const token = request.cookies.get(cookie.name)?.value;
    const response = noStore(NextResponse.json(new APIResponse({ suggestions }).toJSON()));
    if (token && await guestId(token)) response.cookies.set(cookie.name, token, cookie.options);
    return response;
  } catch (error) { return draftError(error, false, request); }
}
