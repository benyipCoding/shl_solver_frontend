import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../_proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratJson("GET", `/karat/sessions/${encodeURIComponent(uid)}`);
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratJson("DELETE", `/karat/sessions/${encodeURIComponent(uid)}`);
}
