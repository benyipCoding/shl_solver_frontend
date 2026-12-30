import { NextRequest } from "next/server";
import { proxyAdminGet } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyAdminGet(
    request,
    "/admin/karat/exam-bans",
    "获取禁考名单与审计记录失败"
  );
}
