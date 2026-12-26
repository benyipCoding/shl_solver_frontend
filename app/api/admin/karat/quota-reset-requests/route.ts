import { NextRequest } from "next/server";
import { proxyAdminGet } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return proxyAdminGet(request, "/admin/karat/quota-reset-requests", "获取开考额度重置申请失败");
}
