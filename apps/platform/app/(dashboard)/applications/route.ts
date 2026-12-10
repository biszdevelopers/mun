import { NextRequest, NextResponse } from "next/server";

export function GET(request: NextRequest) {
  return new NextResponse(null, {
    status: 301,
    headers: { Location: `/forms/registration${new URL(request.url).search}` },
  });
}
