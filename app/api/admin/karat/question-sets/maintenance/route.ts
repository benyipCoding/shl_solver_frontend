import { NextRequest } from "next/server";
import { proxyAdminGet, proxyAdminPost } from "@/app/api/admin/_utils";

export const dynamic = "force-dynamic";

const path = "/admin/karat/question-sets/maintenance";

export async function GET(request: NextRequest) {
  return proxyAdminGet(request, path, "获取题库维护进度失败");
}

export async function POST(request: NextRequest) {
  return proxyAdminPost(request, path, "启动题库维护任务失败");
}
