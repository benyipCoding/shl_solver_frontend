import { NextRequest } from "next/server";
import { proxyAdminGet } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyAdminGet(
    request,
    "/admin/karat/filter-options",
    "获取 Karat 筛选项失败"
  );
}
