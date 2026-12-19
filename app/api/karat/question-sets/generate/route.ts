import { NextRequest } from "next/server";
import { proxyKaratJson } from "../../_proxy";

export async function POST(request: NextRequest) {
  const payload = await request.json();
  return proxyKaratJson("POST", "/karat/question-sets/generate", payload, 30000);
}
