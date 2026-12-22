import { NextRequest, NextResponse } from "next/server";
import { getBackendBaseUrl } from "../../_proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const base = getBackendBaseUrl();
  if (!base) {
    return NextResponse.json(
      { error: "缺少后端基地址配置 (API_BASE_URL)" },
      { status: 503 }
    );
  }

  try {
    const targetUrl = `${base.replace(/\/$/, "")}/karat/shared/${encodeURIComponent(token)}`;
    const upstream = await fetch(targetUrl, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return NextResponse.json(
        { error: payload?.message || payload?.detail || "分享链接不存在或已关闭" },
        { status: upstream.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (payload && typeof payload === "object" && "code" in payload) {
      if (payload.code !== 200) {
        return NextResponse.json(
          { error: payload.message || "分享链接不存在或已关闭" },
          {
            status:
              payload.code >= 400 && payload.code < 600 ? payload.code : 404,
            headers: { "Cache-Control": "no-store" },
          }
        );
      }
      return NextResponse.json(payload.data, {
        headers: { "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "无法加载分享的 Karat 报告，请稍后重试" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
