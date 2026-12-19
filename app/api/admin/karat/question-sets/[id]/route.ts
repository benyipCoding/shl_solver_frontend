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
    `/admin/karat/question-sets/${encodeURIComponent(id)}`,
    "更新 Karat 题组状态失败"
  );
}
