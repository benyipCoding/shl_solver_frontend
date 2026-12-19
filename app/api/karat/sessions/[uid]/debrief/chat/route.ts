import { NextRequest } from "next/server";
import { proxyKaratSseStream } from "../../../../_proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  return proxyKaratSseStream(
    request,
    `/karat/sessions/${encodeURIComponent(uid)}/debrief/chat`
  );
}
