import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../../_proxy";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  const payload = await request.json();
  return proxyKaratJson(
    "POST",
    `/karat/sessions/${encodeURIComponent(uid)}/finish`,
    payload,
    30000
  );
}
