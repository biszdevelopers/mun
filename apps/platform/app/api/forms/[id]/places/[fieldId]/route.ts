import { APIError, APIResponse } from "@basis/schema/api";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { cookieSettings } from "@/app/lib/auth/config";
import { noStore, requireSameOrigin } from "@/app/lib/auth/http";
import { guestCookie } from "@/app/lib/drafts/guest";
import { draftError } from "@/app/lib/drafts/http";
import { readDraft, requireApplication } from "@/app/lib/drafts/store";
import { searchPlaces } from "@/app/lib/applications/places";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; fieldId: string }> }) {
  try {
    requireSameOrigin(request);
    const { id, fieldId } = await params;
    const form = await requireApplication(id);
    const field = form.questions.find(question => question.id === fieldId && question.component === "MappedInput");
    if (!field) throw new APIError("not_found", "This location field could not be found.", 404);
    const draft = await readDraft(id, request.cookies.get(guestCookie().name)?.value, request.cookies.get(cookieSettings().session)?.value);
    if (draft.readOnly) throw new APIError("application_read_only", "This application is read-only.", 403);
    const { query } = z.object({ query: z.string().trim().min(1).max(200) }).parse(await request.json());
    const suggestions = await searchPlaces(query, field.placeTypes);
    return noStore(NextResponse.json(new APIResponse({ suggestions }).toJSON()));
  } catch (error) { return draftError(error, false, request); }
}
