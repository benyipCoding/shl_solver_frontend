"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";

import { useFetch } from "@/context/FetchContext";
import type { KaratCreateSessionRequest, KaratDailySessionQuota } from "@/interfaces/karat";

export function useKaratSessionCreation({ loadQuota = false } = {}) {
  const router = useRouter();
  const { customFetch } = useFetch();
  const [quota, setQuota] = useState<KaratDailySessionQuota>();
  const [creating, startTransition] = useTransition();
  const request = useRef<AbortController | null>(null);
  const exhausted = quota?.remaining === 0;

  // A late response from the lobby or a background refresh must not undo a newer limit.
  const updateQuota = useCallback((next?: KaratDailySessionQuota) => {
    if (!next) return;
    setQuota((previous) => {
      if (!previous) return next;
      if (Date.parse(previous.resets_at) > Date.parse(next.resets_at)) return previous;
      if (previous.resets_at === next.resets_at && previous.remaining < next.remaining) return previous;
      return next;
    });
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
    if (!quota) return;
    const delay = Date.parse(quota.resets_at) - Date.now();
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(refreshQuota, delay < 0 ? 60000 : delay + 250);
    return () => window.clearTimeout(timer);
  }, [quota, refreshQuota]);

  const createSession = (payload: KaratCreateSessionRequest) => {
    if (creating || exhausted) return;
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

  return { quota, updateQuota, creating, exhausted, createSession };
}
