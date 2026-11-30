import { NextRequest } from "next/server";
import { sessionResponse } from "../../../lib/auth/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return sessionResponse(request, true);
}
