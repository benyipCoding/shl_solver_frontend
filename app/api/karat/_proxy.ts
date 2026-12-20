import { NextRequest, NextResponse } from "next/server";
import apiClient from "@/utils/request";

export function getBackendBaseUrl(): string | null {
  return (
    process.env.API_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_BASE_URL?.trim() ||
    null
  );
}

export async function proxyKaratJson(
  method: "GET" | "POST" | "DELETE",
  backendPath: string,
  body?: unknown,
  timeout = 30000
) {
  try {
    const res =
      method === "GET"
        ? await apiClient.get(backendPath, { timeout }).then((r) => r.data)
        : method === "DELETE"
          ? await apiClient.delete(backendPath, { timeout }).then((r) => r.data)
          : await apiClient.post(backendPath, body ?? {}, { timeout }).then((r) => r.data);

    if (res && typeof res === "object" && "code" in res) {
      if (res.code === 202) {
        return NextResponse.json(
          { status: "pending", message: res.message || "处理中" },
          { status: 202 }
        );
      }
      if (res.code !== 200) {
        return NextResponse.json(
          { error: res.message || "Karat 接口请求失败" },
          { status: res.code >= 400 && res.code < 600 ? res.code : 400 }
        );
      }
      return NextResponse.json(res.data);
    }
    return NextResponse.json(res);
  } catch (error: unknown) {
    const errObj = (error && typeof error === "object" ? error : {}) as Record<
      string,
      unknown
    >;
    const status =
      typeof errObj.status === "number" && errObj.status >= 400
        ? errObj.status
        : 500;
    const message =
      (typeof errObj.message === "string" && errObj.message) ||
      (typeof errObj.detail === "string" && errObj.detail) ||
      (typeof errObj.error === "string" && errObj.error) ||
      "Karat 后端服务暂时不可用";
    return NextResponse.json({ error: message }, { status });
  }
}

export async function proxyKaratSseStream(
  request: NextRequest,
  backendPath: string
) {
  const base = getBackendBaseUrl();
  if (!base) {
    return NextResponse.json(
      { error: "缺少后端基地址配置 (API_BASE_URL)" },
      { status: 503 }
    );
  }

  const targetUrl = `${base.replace(/\/$/, "")}${backendPath}`;
  const forwardHeaders = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) forwardHeaders.set("cookie", cookie);
  const contentType = request.headers.get("content-type");
  if (contentType) forwardHeaders.set("content-type", contentType);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) forwardHeaders.set("x-forwarded-for", xff);
  const ua = request.headers.get("user-agent");
  if (ua) forwardHeaders.set("user-agent", ua);

  try {
    const bodyBuffer = await request.arrayBuffer();
    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers: forwardHeaders,
      body: bodyBuffer,
      cache: "no-store",
      signal: request.signal,
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return NextResponse.json(
        { error: errText || "Karat 语音流服务请求失败" },
        { status: upstream.status }
      );
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") || "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    return NextResponse.json(
      { error: "Karat 语音流连接失败，请重试" },
      { status: 502 }
    );
  }
}
