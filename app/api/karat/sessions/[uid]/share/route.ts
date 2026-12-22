import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../../_proxy";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratJson(
    "POST",
    `/karat/sessions/${encodeURIComponent(uid)}/share`
  );
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratJson(
    "DELETE",
    `/karat/sessions/${encodeURIComponent(uid)}/share`
  );
}
