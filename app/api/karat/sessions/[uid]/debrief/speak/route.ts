import { NextRequest, NextResponse } from "next/server";
import { getBackendBaseUrl } from "../../../../_proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  const { uid } = await context.params;
  const base = getBackendBaseUrl();
  if (!base) {
    return NextResponse.json(
      { error: "缺少后端基地址配置 (API_BASE_URL)" },
      { status: 503 }
    );
  }

  const targetUrl = `${base.replace(/\/$/, "")}/karat/sessions/${encodeURIComponent(uid)}/debrief/speak`;
  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  headers.set("content-type", "application/json");

  try {
    const bodyText = await request.text();
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: bodyText,
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "语音合成服务暂不可用" },
        { status: upstream.status }
      );
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new Response(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "语音合成连接失败" },
      { status: 502 }
    );
  }
}
