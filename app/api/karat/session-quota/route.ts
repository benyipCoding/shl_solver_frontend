import { proxyKaratJson } from "../_proxy";

export const dynamic = "force-dynamic";

export async function GET() {
  return proxyKaratJson("GET", "/karat/session-quota");
}
