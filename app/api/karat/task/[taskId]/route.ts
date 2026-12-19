import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../_proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  const { taskId } = await context.params;
  return proxyKaratJson("GET", `/karat/task/${encodeURIComponent(taskId)}`);
}
