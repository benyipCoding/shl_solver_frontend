"use client";

import { useCallback, useEffect, useRef } from "react";
import type { editor as MonacoEditorNS } from "monaco-editor";

export interface TelemetryEventPayload {
  event_type: "window_away" | "external_paste" | "code_burst" | "prompt_copy";
  phase: string;
  part_number?: number | null;
  elapsed_seconds: number;
  duration_ms?: number;
  char_count?: number;
  line_count?: number;
  reason?: "tab_hidden" | "window_blur";
  target?: "editor" | "text_input";
  preview?: string;
}

interface Options {
  sessionUid: string;
  phase: string;
  activePart: number;
  elapsedSeconds: number;
  enabled: boolean;
}

const AWAY_MIN_MS = 1500;
const EXTERNAL_PASTE_MIN_CHARS = 40;
const EXTERNAL_PASTE_MIN_LINES = 3;
const CODE_BURST_MIN_CHARS = 150;
const PROMPT_COPY_MIN_CHARS = 80;
const FLUSH_INTERVAL_MS = 12000;

function normalizeTextFingerprint(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Passive, non-intrusive Focus & Integrity Telemetry collector for Karat Studio.
 * Captures merged window/tab away durations, external pastes (excluding internal editor
 * copy-paste & programmatic AI/Reset edits), sudden bulk code insertions, and long prompt copies.
 */
export function useIntegrityTelemetry({
  sessionUid,
  phase,
  activePart,
  elapsedSeconds,
  enabled,
}: Options) {
  const queueRef = useRef<TelemetryEventPayload[]>([]);
  const phaseRef = useRef(phase);
  const partRef = useRef(activePart);
  const elapsedRef = useRef(elapsedSeconds);
  const enabledRef = useRef(enabled);

  phaseRef.current = phase;
  partRef.current = activePart;
  elapsedRef.current = elapsedSeconds;
  enabledRef.current = enabled;

  // Away-window tracking (merges simultaneous blur + visibilitychange into one interval)
  const awayStartMsRef = useRef<number | null>(null);
  const awayStartElapsedRef = useRef<number>(0);
  const awayReasonRef = useRef<"tab_hidden" | "window_blur">("window_blur");

  // False-positive suppression registries
  const programmaticUntilRef = useRef<number>(0);
  const lastPasteAtRef = useRef<number>(0);
  const internalCopiesRef = useRef<string[]>([]);

  const recordInternalCopy = useCallback((text: string) => {
    const fp = normalizeTextFingerprint(text);
    if (!fp) return;
    const list = internalCopiesRef.current;
    list.push(fp);
    if (list.length > 25) {
      list.splice(0, list.length - 25);
    }
  }, []);

  const isInternalCopy = useCallback((text: string): boolean => {
    const fp = normalizeTextFingerprint(text);
    if (!fp) return true;
    return internalCopiesRef.current.some(
      (saved) => saved === fp || (fp.length >= 20 && saved.includes(fp))
    );
  }, []);

  const markProgrammaticEdit = useCallback((windowMs = 1500) => {
    programmaticUntilRef.current = Math.max(
      programmaticUntilRef.current,
      Date.now() + windowMs
    );
  }, []);

  const flushNow = useCallback(
    async (useBeacon = false) => {
      // Close any open away interval if flushing on exit/finish
      if (awayStartMsRef.current !== null && useBeacon) {
        const dur = Date.now() - awayStartMsRef.current;
        if (dur >= AWAY_MIN_MS) {
          queueRef.current.push({
            event_type: "window_away",
            phase: phaseRef.current,
            part_number: partRef.current >= 1 ? partRef.current : null,
            elapsed_seconds: awayStartElapsedRef.current,
            duration_ms: Math.min(dur, 3_600_000),
            reason: awayReasonRef.current,
          });
        }
        awayStartMsRef.current = null;
      }

      if (queueRef.current.length === 0) return;
      const batch = queueRef.current.splice(0, 50);
      const url = `/api/karat/sessions/${encodeURIComponent(sessionUid)}/telemetry`;
      const bodyStr = JSON.stringify({ events: batch });

      try {
        if (useBeacon && typeof navigator !== "undefined" && "sendBeacon" in navigator) {
          const blob = new Blob([bodyStr], { type: "application/json" });
          const sent = navigator.sendBeacon(url, blob);
          if (sent) return;
        }
        await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          keepalive: true,
          body: bodyStr,
        });
      } catch {
        // Best-effort telemetry: never disturb candidate exam flow
      }
    },
    [sessionUid]
  );

  const enqueue = useCallback(
    (ev: TelemetryEventPayload) => {
      if (!enabledRef.current) return;
      queueRef.current.push(ev);
      if (queueRef.current.length >= 5) {
        void flushNow(false);
      }
    },
    [flushNow]
  );

  // 1. Track tab switches (visibilitychange) & app/monitor focus loss (blur/focus)
  useEffect(() => {
    if (!enabled) return;

    const markAway = (reason: "tab_hidden" | "window_blur") => {
      if (!enabledRef.current) return;
      if (awayStartMsRef.current === null) {
        awayStartMsRef.current = Date.now();
        awayStartElapsedRef.current = elapsedRef.current;
        awayReasonRef.current = reason;
      } else if (reason === "tab_hidden") {
        // Upgrade blur -> tab_hidden when both fire milliseconds apart
        awayReasonRef.current = "tab_hidden";
      }
    };

    const markReturned = () => {
      if (awayStartMsRef.current === null) return;
      if (document.visibilityState === "hidden") return;
      const dur = Date.now() - awayStartMsRef.current;
      const startElapsed = awayStartElapsedRef.current;
      const reason = awayReasonRef.current;
      awayStartMsRef.current = null;
      if (dur >= AWAY_MIN_MS) {
        enqueue({
          event_type: "window_away",
          phase: phaseRef.current,
          part_number: partRef.current >= 1 ? partRef.current : null,
          elapsed_seconds: startElapsed,
          duration_ms: Math.min(dur, 3_600_000),
          reason,
        });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        markAway("tab_hidden");
      } else {
        markReturned();
      }
    };
    const onBlur = () => markAway("window_blur");
    const onFocus = () => markReturned();
    const onPageHide = () => {
      void flushNow(true);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);

    const intervalId = window.setInterval(() => {
      void flushNow(false);
    }, FLUSH_INTERVAL_MS);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      window.clearInterval(intervalId);
      void flushNow(true);
    };
  }, [enabled, enqueue, flushNow]);

  // 2. Attach Monaco Editor listeners (external paste + bulk code burst + internal copy)
  const attachMonacoEditor = useCallback(
    (editor: MonacoEditorNS.IStandaloneCodeEditor) => {
      const domNode = editor.getDomNode();
      const onInternalCopy = () => {
        const sel = editor.getSelection();
        const model = editor.getModel();
        if (sel && model) {
          const selected = model.getValueInRange(sel);
          if (selected) recordInternalCopy(selected);
        }
      };
      domNode?.addEventListener("copy", onInternalCopy, true);
      domNode?.addEventListener("cut", onInternalCopy, true);

      const pasteDisp = editor.onDidPaste((e) => {
        if (!enabledRef.current) return;
        if (Date.now() < programmaticUntilRef.current) return;
        lastPasteAtRef.current = Date.now();
        const model = editor.getModel();
        if (!model) return;
        const pasted = model.getValueInRange(e.range) || "";
        if (!pasted.trim()) return;
        if (isInternalCopy(pasted)) return;

        const charCount = pasted.length;
        const lineCount = pasted.split(/\r?\n/).length;
        if (
          charCount >= EXTERNAL_PASTE_MIN_CHARS ||
          lineCount >= EXTERNAL_PASTE_MIN_LINES
        ) {
          enqueue({
            event_type: "external_paste",
            phase: phaseRef.current,
            part_number: partRef.current >= 1 ? partRef.current : null,
            elapsed_seconds: elapsedRef.current,
            char_count: charCount,
            line_count: lineCount,
            target: "editor",
            preview: pasted.trim().slice(0, 220),
          });
        }
      });

      const contentDisp = editor.onDidChangeModelContent((e) => {
        if (!enabledRef.current) return;
        if (e.isFlush || e.isUndoing || e.isRedoing) return;
        if (Date.now() < programmaticUntilRef.current) return;
        if (Date.now() - lastPasteAtRef.current < 700) return;

        const inserted = e.changes.map((c) => c.text).join("");
        if (inserted.length >= CODE_BURST_MIN_CHARS && !isInternalCopy(inserted)) {
          enqueue({
            event_type: "code_burst",
            phase: phaseRef.current,
            part_number: partRef.current >= 1 ? partRef.current : null,
            elapsed_seconds: elapsedRef.current,
            char_count: inserted.length,
            line_count: inserted.split(/\r?\n/).length,
            target: "editor",
            preview: inserted.trim().slice(0, 220),
          });
        }
      });

      return () => {
        domNode?.removeEventListener("copy", onInternalCopy, true);
        domNode?.removeEventListener("cut", onInternalCopy, true);
        pasteDisp.dispose();
        contentDisp.dispose();
      };
    },
    [enqueue, isInternalCopy, recordInternalCopy]
  );

  // 3. Detect external paste into fallback text input
  const handleTextInputPaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      if (!enabledRef.current) return;
      const pasted = e.clipboardData?.getData("text") || "";
      if (!pasted.trim()) return;
      if (isInternalCopy(pasted)) return;
      if (pasted.length >= EXTERNAL_PASTE_MIN_CHARS) {
        enqueue({
          event_type: "external_paste",
          phase: phaseRef.current,
          part_number: partRef.current >= 1 ? partRef.current : null,
          elapsed_seconds: elapsedRef.current,
          char_count: pasted.length,
          line_count: pasted.split(/\r?\n/).length,
          target: "text_input",
          preview: pasted.trim().slice(0, 220),
        });
      }
    },
    [enqueue, isInternalCopy]
  );

  // 4. Detect long copy from Problem Statement / Discussion Prompt pane
  const handlePromptCopy = useCallback(() => {
    if (!enabledRef.current) return;
    const selected =
      typeof window !== "undefined" ? window.getSelection()?.toString() || "" : "";
    const trimmed = selected.trim();
    if (trimmed.length >= PROMPT_COPY_MIN_CHARS) {
      enqueue({
        event_type: "prompt_copy",
        phase: phaseRef.current,
        part_number: partRef.current >= 1 ? partRef.current : null,
        elapsed_seconds: elapsedRef.current,
        char_count: trimmed.length,
        preview: trimmed.slice(0, 180),
      });
    }
  }, [enqueue]);

  return {
    attachMonacoEditor,
    markProgrammaticEdit,
    handleTextInputPaste,
    handlePromptCopy,
    flushNow,
  };
}
