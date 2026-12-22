import { NextRequest } from "next/server";
import { proxyAdminGet } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  const { uid } = await params;
  return proxyAdminGet(
    request,
    `/admin/karat/sessions/${encodeURIComponent(uid)}/report`,
    "获取 Karat 评估报告失败"
  );
}
