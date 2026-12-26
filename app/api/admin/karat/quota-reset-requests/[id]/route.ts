import { NextRequest } from "next/server";
import { proxyAdminPatch } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return proxyAdminPatch(
    request,
    `/admin/karat/quota-reset-requests/${encodeURIComponent(id)}`,
    "处理开考额度重置申请失败"
  );
}
