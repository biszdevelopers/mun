import { NextRequest, NextResponse } from "next/server";
import { requireApplication } from "@/app/lib/drafts/store";
import { draftError } from "@/app/lib/drafts/http";

type Context = { params: Promise<{ path: string[] }> };

async function move(request: NextRequest, { params }: Context, status: 301 | 308) {
  try {
    const [id, ...suffix] = (await params).path;
    await requireApplication(id);
    const destination = new URL(request.url);
    destination.pathname = `/forms/${id}${suffix.length ? `/${suffix.map(encodeURIComponent).join("/")}` : ""}`;
    return new NextResponse(null, { status, headers: { Location: destination.pathname + destination.search } });
  } catch (error) { return draftError(error, true, request); }
}

export function GET(request: NextRequest, context: Context) {
  return move(request, context, 301);
}

// Preserve submitted form data from older pages that are still open.
export function POST(request: NextRequest, context: Context) {
  return move(request, context, 308);
}
