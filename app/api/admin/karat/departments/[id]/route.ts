import { NextRequest } from "next/server";
import { proxyAdminDelete, proxyAdminPatch } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyAdminPatch(
    request,
    `/admin/karat/departments/${encodeURIComponent(id)}`,
    "更新 Karat 部门失败"
  );
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyAdminDelete(
    request,
    `/admin/karat/departments/${encodeURIComponent(id)}`,
    "删除 Karat 部门失败"
  );
}
