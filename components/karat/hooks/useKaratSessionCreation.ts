"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

import { useFetch } from "@/context/FetchContext";
import type { KaratCreateSessionRequest, KaratDailySessionQuota } from "@/interfaces/karat";

const resetPath = "/api/karat/session-quota/reset-requests";

// Ordering by day and review protects against late options/refresh responses.
// Only approval can restore attempts within the same day.
function mergeQuota(current: KaratDailySessionQuota | undefined, next: KaratDailySessionQuota) {
  if (!current) return next;
  if (Boolean(current.is_exam_banned) !== Boolean(next.is_exam_banned)) return next;
  const dayChange = Date.parse(next.resets_at) - Date.parse(current.resets_at);
  if (dayChange !== 0) return dayChange > 0 ? next : current;
  const prior = current.latest_request;
  const incoming = next.latest_request;
  const requestChange = (incoming?.id ?? 0) - (prior?.id ?? 0);
  if (requestChange !== 0) return requestChange > 0 ? next : current;
  if (prior?.status !== incoming?.status) return prior?.status === "pending" ? next : current;
  return next.remaining <= current.remaining ? next : current;
}

export function useKaratSessionCreation({ loadQuota = false } = {}) {
  const router = useRouter();
  const { customFetch } = useFetch();
  const [quota, setQuota] = useState<KaratDailySessionQuota>();
  const [creating, startTransition] = useTransition();
  const [requesting, setRequesting] = useState(false);
  const request = useRef<AbortController | null>(null);
  const notified = useRef<number | null>(null);
  const exhausted = quota?.remaining === 0;
  const banned = Boolean(quota?.is_exam_banned);
  const pending = quota?.latest_request?.status === "pending";

  const updateQuota = useCallback((next?: KaratDailySessionQuota) => {
    if (next) setQuota((previous) => mergeQuota(previous, next));
  }, []);

  const refreshQuota = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await customFetch("/api/karat/session-quota", {
        cache: "no-store", signal: controller.signal,
      }, true);
      if (!response.ok) throw new Error("Quota unavailable");
      const next: KaratDailySessionQuota = await response.json();
      if (!controller.signal.aborted) updateQuota(next);
    } catch {
      // A failed midnight refresh must not lock the user out for the next day.
      // The create endpoint always checks the actual remaining quota.
      if (!controller.signal.aborted) {
        setQuota((q) => q && Date.parse(q.resets_at) <= Date.now() ? undefined : q);
      }
    }
  }, [customFetch, updateQuota]);

  useEffect(() => {
    // The lobby gets its initial quota with the exam options. Reports load only the quota.
    if (loadQuota) void refreshQuota();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshQuota();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refreshQuota();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      request.current?.abort();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [loadQuota, refreshQuota]);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshQuota();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [pending, refreshQuota]);

  const notification = quota?.notification;
  useEffect(() => {
    if (!notification || document.visibilityState !== "visible" || notified.current === notification.id) return;
    notified.current = notification.id;
    const announce = notification.status === "approved" ? toast.success : toast;
    announce(notification.message, { id: `karat-reset-${notification.id}`, duration: 6000 });
    // A failed acknowledgement leaves the decision unread for the next visit.
    void customFetch(`${resetPath}/${notification.id}/read`, {
      method: "POST", keepalive: true,
    }).catch(() => {});
  }, [customFetch, notification]);

  useEffect(() => {
    if (!quota) return;
    const delay = Date.parse(quota.resets_at) - Date.now();
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(refreshQuota, delay < 0 ? 60000 : delay + 250);
    return () => window.clearTimeout(timer);
  }, [quota, refreshQuota]);

  const requestReset = async () => {
    if (requesting || !exhausted || pending || banned) return;
    setRequesting(true);
    try {
      const response = await customFetch(resetPath, { method: "POST" }, true);
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "申请未提交，请稍后重试");
        await refreshQuota();
        return;
      }
      updateQuota(data);
    } catch {
      toast.error("暂时无法确认申请结果，正在刷新额度");
      await refreshQuota();
    } finally {
      setRequesting(false);
    }
  };

  const createSession = (payload: KaratCreateSessionRequest) => {
    if (creating || exhausted || banned) return;
    startTransition(async () => {
      try {
        const response = await customFetch("/api/karat/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }, true);
        const data = await response.json();
        if (!response.ok || !data.session_uid) {
          if (response.status === 429) {
            if (quota) updateQuota({ ...quota, remaining: 0 });
            void refreshQuota();
          } else if (response.status === 403) {
            if (quota) updateQuota({ ...quota, is_exam_banned: true });
            void refreshQuota();
          }
          toast.error(data.error || "创建考场失败");
          return;
        }
        startTransition(() => router.push(`/karat/session/${data.session_uid}`));
      } catch {
        toast.error("创建 Karat 考场异常");
      }
    });
  };

  return {
    quotaNotice: { quota, requesting, requestReset },
    updateQuota, creating, exhausted, banned, createSession,
  };
}
