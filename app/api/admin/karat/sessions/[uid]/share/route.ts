import { NextRequest, NextResponse } from "next/server";
import apiClient from "@/utils/request";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  try {
    const { uid } = await params;
    const res = await apiClient.post(
      `/admin/karat/sessions/${encodeURIComponent(uid)}/share`,
      {}
    );
    return NextResponse.json(res.data, { status: res.status });
  } catch (error: unknown) {
    const err = error as {
      response?: { status?: number; data?: unknown };
      status?: number;
      message?: string;
    };
    const status = err?.response?.status || err?.status || 500;
    const body = err?.response?.data || {
      error: err?.message || "开启 Karat 分享链接失败",
    };
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  try {
    const { uid } = await params;
    const res = await apiClient.delete(
      `/admin/karat/sessions/${encodeURIComponent(uid)}/share`
    );
    return NextResponse.json(res.data, { status: res.status });
  } catch (error: unknown) {
    const err = error as {
      response?: { status?: number; data?: unknown };
      status?: number;
      message?: string;
    };
    const status = err?.response?.status || err?.status || 500;
    const body = err?.response?.data || {
      error: err?.message || "关闭 Karat 分享链接失败",
    };
    return NextResponse.json(body, { status });
  }
}
