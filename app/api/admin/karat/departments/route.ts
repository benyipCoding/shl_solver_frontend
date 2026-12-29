import { NextRequest } from "next/server";
import { proxyAdminGet, proxyAdminPost } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return proxyAdminGet(
    request,
    "/admin/karat/departments",
    "获取 Karat 部门列表失败"
  );
}

export async function POST(request: NextRequest) {
  return proxyAdminPost(
    request,
    "/admin/karat/departments",
    "创建 Karat 部门失败"
  );
}
