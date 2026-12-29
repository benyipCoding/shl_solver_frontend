import { NextRequest } from "next/server";
import { proxyAdminGet, proxyAdminPut } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  return proxyAdminGet(
    request,
    `/admin/karat/users/${encodeURIComponent(userId)}/profile`,
    "获取考生档案失败"
  );
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  return proxyAdminPut(
    request,
    `/admin/karat/users/${encodeURIComponent(userId)}/profile`,
    "更新考生档案失败"
  );
}
