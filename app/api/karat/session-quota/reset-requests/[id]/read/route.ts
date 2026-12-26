import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../../../_proxy";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyKaratJson("POST", `/karat/session-quota/reset-requests/${encodeURIComponent(id)}/read`);
}
