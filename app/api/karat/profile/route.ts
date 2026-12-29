import { NextRequest, NextResponse } from "next/server";
import { proxyKaratJson } from "../_proxy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const compact = request.nextUrl.searchParams.get("include_options") === "false";
  return proxyKaratJson("GET", compact ? "/karat/profile?include_options=false" : "/karat/profile");
}

export async function PUT(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "考生资料格式不正确" }, { status: 400 });
  }
  return proxyKaratJson("PUT", "/karat/profile", body);
}
