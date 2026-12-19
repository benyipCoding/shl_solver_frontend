import { NextRequest } from "next/server";
import { proxyAdminGet } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyAdminGet(
    request,
    "/admin/karat/overview",
    "获取 Karat 运营概览失败"
  );
}
