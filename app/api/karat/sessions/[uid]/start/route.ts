import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../../_proxy";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratJson("POST", `/karat/sessions/${encodeURIComponent(uid)}/start`);
}
