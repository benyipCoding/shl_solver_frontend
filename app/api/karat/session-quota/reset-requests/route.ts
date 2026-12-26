import { proxyKaratJson } from "../../_proxy";

export async function POST() {
  return proxyKaratJson("POST", "/karat/session-quota/reset-requests");
}
