import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../../_proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  let body: unknown = { events: [] };
  try {
    body = await request.json();
  } catch {
    body = { events: [] };
  }
  return proxyKaratJson(
    "POST",
    `/karat/sessions/${encodeURIComponent(uid)}/telemetry`,
    body,
    10000
  );
}
