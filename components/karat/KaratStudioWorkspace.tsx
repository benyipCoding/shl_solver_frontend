"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  EyeOff,
  Flag,
  HelpCircle,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  Rocket,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Terminal,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import {
  CodeExecutionResponse,
  KaratAdminAutopilotResponse,
  KaratAutopilotAction,
  KaratAutopilotQuality,
  KaratLanguage,
  KaratSessionDetail,
  KaratStateUpdateEvent,
  TranscriptTurnItem,
} from "@/interfaces/karat";
import { consumeSseStream } from "./hooks/sseClient";
import {
  AudioChunkPayload,
  useAudioQueuePlayer,
} from "./hooks/useAudioQueuePlayer";
import { useIntegrityTelemetry } from "./hooks/useIntegrityTelemetry";
import { RecordedAudioResult, useVoiceRecorder } from "./hooks/useVoiceRecorder";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-[#1e1e1e] text-slate-400 text-sm">
      <Loader2 className="w-4 h-4 animate-spin mr-2" />
      Loading Karat Studio Editor...
    </div>
  ),
});

interface Props {
  initialSession: KaratSessionDetail;
}

function formatTestValue(val: unknown): string {
  if (val === undefined) return "undefined";
  try {
    const compact = JSON.stringify(val);
    if (compact !== undefined && compact.length <= 72) {
      return compact;
    }
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

function formatFunctionCall(fnName: string, args: unknown[]): string {
  if (!args || args.length === 0) return `${fnName}()`;
  const compactArgs = args.map((a) => {
    try {
      return JSON.stringify(a);
    } catch {
      return String(a);
    }
  });
  const singleLine = `${fnName}(${compactArgs.join(", ")})`;
  if (singleLine.length <= 76) return singleLine;
  const indented = args
    .map((a) =>
      formatTestValue(a)
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n")
    )
    .join(",\n");
  return `${fnName}(\n${indented}\n)`;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatAiAssistQuality(quality?: string | null): string {
  if (quality === "correct") return "正确参考";
  if (quality === "partial") return "部分正确";
  if (quality === "wrong") return "错误/卡壳";
  return "";
}

function monacoLanguage(lang: string): string {
  if (lang === "python") return "python";
  if (lang === "typescript") return "typescript";
  if (lang === "javascript") return "javascript";
  if (lang === "java") return "java";
  if (lang === "go") return "go";
  if (lang === "sql") return "sql";
  return "plaintext";
}

function MicVolumeBars({ level }: { level: number }) {
  // 5-bar real-time audio equalizer that lights up intuitively with voice loudness
  const weights = [0.55, 0.85, 1.0, 0.85, 0.55];
  const thresholds = [6, 16, 28, 45, 62];
  return (
    <span
      className="inline-flex items-end gap-[3px] h-4 px-1"
      title="麦克风实时音量"
      aria-label="麦克风实时音量"
    >
      {weights.map((w, idx) => {
        const active = level >= thresholds[idx];
        const heightPct = active
          ? Math.max(30, Math.min(100, Math.round(level * w * 1.35)))
          : 22;
        return (
          <span
            key={idx}
            className={`w-[3px] rounded-full transition-all duration-75 ${
              active ? "bg-white" : "bg-white/35"
            }`}
            style={{ height: `${heightPct}%` }}
          />
        );
      })}
    </span>
  );
}

export default function KaratStudioWorkspace({ initialSession }: Props) {
  const router = useRouter();
  const { customFetch } = useFetch();

  const [session, setSession] = useState<KaratSessionDetail>(initialSession);
  const [remainingSec, setRemainingSec] = useState<number>(
    initialSession.remaining_seconds
  );
  const [activePartTab, setActivePartTab] = useState<number>(
    Math.max(1, initialSession.unlocked_part || 1)
  );
  const [language, setLanguage] = useState<KaratLanguage>(initialSession.language);
  const [codeByPart, setCodeByPart] = useState<Record<string, string>>(
    initialSession.latest_code_by_part || {}
  );
  const [transcript, setTranscript] = useState<TranscriptTurnItem[]>(
    initialSession.transcript || []
  );

  // Voice & AI Streaming states
  const [aiStatus, setAiStatus] = useState<
    "idle" | "transcribing" | "thinking" | "speaking"
  >("idle");
  const [streamingAiText, setStreamingAiText] = useState<string>("");
  const [micMode, setMicMode] = useState<"ptt" | "vad">("vad");
  const [autoStopEnabled, setAutoStopEnabled] = useState<boolean>(true);
  const [silenceDurationMs, setSilenceDurationMs] = useState<number>(3500);
  const [textInput, setTextInput] = useState<string>("");
  const [showSubtitlesInPractice, setShowSubtitlesInPractice] = useState(true);
  const [activeGlossaryTerm, setActiveGlossaryTerm] = useState<string | null>(null);

  // Code Execution & Resizable Split Pane states
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [isSubmittingTests, setIsSubmittingTests] = useState(false);
  const [execResult, setExecResult] = useState<CodeExecutionResponse | null>(null);
  const [consoleTab, setConsoleTab] = useState<"output" | "tests">("output");
  const [consoleHeightRatio, setConsoleHeightRatio] = useState<number>(30); // % of editor+console height
  const [isResizingConsole, setIsResizingConsole] = useState<boolean>(false);
  const editorSplitRef = useRef<HTMLDivElement | null>(null);
  const [transcriptHeightRatio, setTranscriptHeightRatio] = useState<number | null>(null); // null = smart phase default
  const [isResizingTranscript, setIsResizingTranscript] = useState<boolean>(false);
  const leftSplitRef = useRef<HTMLDivElement | null>(null);

  // Evaluation Overlay states
  const [isFinishing, setIsFinishing] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string>("");

  // Open AI-Assisted Practice ("AI辅助答题") states — all generated answers/code are tagged for audit
  const [autopilotOpen, setAutopilotOpen] = useState<boolean>(false);
  const [autopilotQuality, setAutopilotQuality] =
    useState<KaratAutopilotQuality>("correct");
  const [autopilotBusy, setAutopilotBusy] = useState<
    null | "answer_send" | "code_run"
  >(null);
  const [aiAssistedParts, setAiAssistedParts] = useState<number[]>([]);
  const aiCodeQualityByPartRef = useRef<Record<string, KaratAutopilotQuality>>(
    {}
  );

  const abortRef = useRef<AbortController | null>(null);
  const lastCandidateSpeechAtRef = useRef<number>(Date.now());
  const nudgedPartsRef = useRef<Set<number>>(new Set());
  const firedCheckpointsRef = useRef<Set<string>>(new Set());
  const greetedRef = useRef<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const codeByPartRef = useRef(codeByPart);
  codeByPartRef.current = codeByPart;

  const isZh = session.interview_language === "zh";
  const { isSpeaking, enqueueChunk, stopAll } = useAudioQueuePlayer(
    isZh ? "zh-CN" : "en-US"
  );

  useEffect(() => {
    if (isSpeaking) {
      setAiStatus("speaking");
    } else if (aiStatus === "speaking") {
      setAiStatus("idle");
    }
  }, [isSpeaking, aiStatus]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript, streamingAiText]);

  // Restore user preferences for console split ratio & VAD auto-stop settings
  useEffect(() => {
    try {
      const savedRatio = Number(window.localStorage.getItem("karat_console_ratio"));
      if (Number.isFinite(savedRatio) && savedRatio >= 14 && savedRatio <= 76) {
        setConsoleHeightRatio(savedRatio);
      }
      const savedTranscriptRatio = Number(
        window.localStorage.getItem("karat_transcript_ratio")
      );
      if (
        Number.isFinite(savedTranscriptRatio) &&
        savedTranscriptRatio >= 18 &&
        savedTranscriptRatio <= 78
      ) {
        setTranscriptHeightRatio(savedTranscriptRatio);
      }
      const savedAutoStop = window.localStorage.getItem("karat_auto_stop_enabled");
      if (savedAutoStop === "0" || savedAutoStop === "false") {
        setAutoStopEnabled(false);
      } else if (savedAutoStop === "1" || savedAutoStop === "true") {
        setAutoStopEnabled(true);
      }
      const savedSilence = Number(window.localStorage.getItem("karat_silence_ms"));
      if ([2500, 3500, 5000].includes(savedSilence)) {
        setSilenceDurationMs(savedSilence);
      }
    } catch {
      // Ignore storage access errors in private mode
    }
  }, []);

  const updateConsoleRatio = useCallback((nextRatio: number) => {
    const clamped = Math.max(14, Math.min(76, Math.round(nextRatio * 10) / 10));
    setConsoleHeightRatio(clamped);
    try {
      window.localStorage.setItem("karat_console_ratio", String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const updateTranscriptRatio = useCallback((nextRatio: number | null) => {
    if (nextRatio === null) {
      setTranscriptHeightRatio(null);
      try {
        window.localStorage.removeItem("karat_transcript_ratio");
      } catch {
        // ignore
      }
      return;
    }
    const clamped = Math.max(18, Math.min(78, Math.round(nextRatio * 10) / 10));
    setTranscriptHeightRatio(clamped);
    try {
      window.localStorage.setItem("karat_transcript_ratio", String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const handleTranscriptSplitterPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsResizingTranscript(true);
    },
    []
  );

  const handleTranscriptSplitterPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizingTranscript || !leftSplitRef.current) return;
      const rect = leftSplitRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const distFromBottom = rect.bottom - e.clientY;
      const pct = (distFromBottom / rect.height) * 100;
      updateTranscriptRatio(pct);
    },
    [isResizingTranscript, updateTranscriptRatio]
  );

  const handleTranscriptSplitterPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizingTranscript) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsResizingTranscript(false);
    },
    [isResizingTranscript]
  );

  const handleToggleAutoStop = useCallback(() => {
    setAutoStopEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("karat_auto_stop_enabled", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleChangeSilenceMs = useCallback((ms: number) => {
    setSilenceDurationMs(ms);
    try {
      window.localStorage.setItem("karat_silence_ms", String(ms));
    } catch {
      // ignore
    }
  }, []);

  const handleSplitterPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsResizingConsole(true);
    },
    []
  );

  const handleSplitterPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizingConsole || !editorSplitRef.current) return;
      const rect = editorSplitRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const distFromBottom = rect.bottom - e.clientY;
      const pct = (distFromBottom / rect.height) * 100;
      updateConsoleRatio(pct);
    },
    [isResizingConsole, updateConsoleRatio]
  );

  const handleSplitterPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isResizingConsole) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsResizingConsole(false);
    },
    [isResizingConsole]
  );

  const elapsedSec = useMemo(
    () => Math.max(0, session.duration_seconds - remainingSec),
    [session.duration_seconds, remainingSec]
  );

  const telemetryActive =
    session.phase !== "LOBBY" &&
    session.phase !== "COMPLETED" &&
    session.phase !== "EVALUATING" &&
    session.phase !== "ABANDONED";
  const telemetry = useIntegrityTelemetry({
    sessionUid: session.session_uid,
    phase: session.phase,
    activePart: activePartTab,
    elapsedSeconds: elapsedSec,
    enabled: telemetryActive,
  });
  const { markProgrammaticEdit } = telemetry;
  const monacoCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    return () => {
      monacoCleanupRef.current?.();
      monacoCleanupRef.current = null;
    };
  }, []);

  const activePartObj = useMemo(
    () =>
      session.unlocked_parts.find((p) => p.part_number === activePartTab) ||
      session.unlocked_parts[session.unlocked_parts.length - 1] ||
      null,
    [session.unlocked_parts, activePartTab]
  );

  const currentCode = useMemo(() => {
    const key = String(activePartTab);
    if (codeByPart[key] !== undefined) return codeByPart[key];
    return activePartObj?.starter_code?.[language] || "";
  }, [activePartTab, codeByPart, activePartObj, language]);

  const handleSseEvent = useCallback(
    (event: string, data: Record<string, unknown>) => {
      if (event === "user_transcript") {
        const turn: TranscriptTurnItem = {
          seq: Number(data.seq || Date.now()),
          role: "candidate",
          phase: String(data.phase || session.phase),
          text: String(data.text || ""),
          hint_level: 0,
          elapsed_seconds: Number(data.elapsed_seconds || 0),
          ai_assisted: Boolean(data.ai_assisted),
          ai_assist_quality:
            typeof data.ai_assist_quality === "string"
              ? data.ai_assist_quality
              : null,
        };
        setTranscript((prev) => [...prev, turn]);
        setAiStatus("thinking");
        lastCandidateSpeechAtRef.current = Date.now();
      } else if (event === "ai_text_delta") {
        const piece = String(data.text || "");
        setStreamingAiText((prev) => (prev ? `${prev} ${piece}` : piece));
      } else if (event === "ai_audio_chunk") {
        enqueueChunk(data as unknown as AudioChunkPayload);
      } else if (event === "state_update") {
        const upd = data as unknown as KaratStateUpdateEvent;
        const prevUnlocked = session.unlocked_part;
        setSession((prev) => ({
          ...prev,
          phase: upd.phase,
          unlocked_part: upd.unlocked_part,
          discussion_index: upd.discussion_index,
          hint_count: upd.hint_count,
          current_discussion_prompt: upd.current_discussion_prompt,
          unlocked_parts: upd.unlocked_parts,
        }));
        setRemainingSec(upd.remaining_seconds);
        if (upd.ai_full_text) {
          setTranscript((prev) => [
            ...prev,
            {
              seq: upd.ai_seq || Date.now(),
              role: "interviewer",
              phase: upd.phase,
              text: upd.ai_full_text,
              hint_level: upd.hint_level || 0,
              elapsed_seconds: upd.elapsed_seconds || 0,
            },
          ]);
        }
        setStreamingAiText("");

        // Auto-switch to newly unlocked coding part and pre-populate starter code if empty
        if (upd.unlocked_part > prevUnlocked && upd.unlocked_part >= 1) {
          markProgrammaticEdit(1800);
          setActivePartTab(upd.unlocked_part);
          lastCandidateSpeechAtRef.current = Date.now();
          const newPart = upd.unlocked_parts.find(
            (p) => p.part_number === upd.unlocked_part
          );
          if (newPart) {
            setCodeByPart((prev) => {
              const k = String(upd.unlocked_part);
              // A language switch before unlock can leave the original template cached.
              if (prev[k] && !Object.values(newPart.starter_code).includes(prev[k])) {
                return prev;
              }
              return {
                ...prev,
                [k]: newPart.starter_code[language] ?? "",
              };
            });
          }
          toast.success(
            session.coding_style === "debug_modify"
              ? isZh
                ? `已解锁 Part ${upd.unlocked_part}（已有代码排错改造），请先阅读预置代码并运行测试定位问题`
                : `Unlocked Part ${upd.unlocked_part} (Debug & Modify) — inspect the pre-loaded code and run Sample Tests first`
              : isZh
                ? `已解锁 Coding Part ${upd.unlocked_part}，请先读题并用中文口述思路`
                : `已解锁 Coding Part ${upd.unlocked_part}，请先阅读英文题干并用英文复述思路`
          );
        }
      } else if (event === "empty_speech") {
        toast(String(data.message || "未检测到清晰人声，请重试"), { icon: "🎙️" });
        setAiStatus("idle");
      } else if (event === "error") {
        toast.error(String(data.message || "语音交互出现异常"));
        setAiStatus("idle");
      } else if (event === "done") {
        setStreamingAiText("");
        setAiStatus((cur) => (cur === "speaking" ? "speaking" : "idle"));
      }
    },
    [enqueueChunk, isZh, language, markProgrammaticEdit, session.coding_style, session.phase, session.unlocked_part]
  );

  const sendProactiveEvent = useCallback(
    async (
      eventType:
        | "SESSION_START"
        | "CODE_RUN_RESULT"
        | "PART_SUBMITTED"
        | "SILENCE_NUDGE"
        | "TIME_CHECKPOINT"
        | "REQUEST_HINT"
        | "ADVANCE_PHASE",
      extra?: Record<string, unknown>
    ) => {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setAiStatus("thinking");
      setStreamingAiText("");

      try {
        const resp = await customFetch(
          `/api/karat/sessions/${session.session_uid}/event`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              event_type: eventType,
              code: codeByPartRef.current[String(activePartTab)] || "",
              language,
              part_number: activePartTab,
              elapsed_seconds: elapsedSec,
              ...extra,
            }),
            signal: ctrl.signal,
          },
          true
        );
        await consumeSseStream(resp, (msg) =>
          handleSseEvent(msg.event, msg.data)
        );
      } catch (err) {
        if (!(err instanceof Error && err.name === "AbortError")) {
          toast.error(err instanceof Error ? err.message : "AI 响应失败");
        }
        setAiStatus("idle");
      }
    },
    [activePartTab, customFetch, elapsedSec, handleSseEvent, language, session.session_uid]
  );

  const sendCandidateTurn = useCallback(
    async (payload: {
      audio?: RecordedAudioResult;
      text?: string;
      aiAssisted?: boolean;
      aiAssistQuality?: KaratAutopilotQuality;
    }) => {
      if (abortRef.current) abortRef.current.abort();
      stopAll();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setAiStatus(payload.audio ? "transcribing" : "thinking");
      setStreamingAiText("");

      const form = new FormData();
      if (payload.audio) {
        const ext = payload.audio.mimeType.includes("mp4")
          ? "m4a"
          : payload.audio.mimeType.includes("ogg")
            ? "ogg"
            : "webm";
        form.append("audio", payload.audio.blob, `speech.${ext}`);
      }
      if (payload.text) {
        form.append("text", payload.text);
      }
      if (payload.aiAssisted) {
        form.append("ai_assisted", "true");
        if (payload.aiAssistQuality) {
          form.append("ai_assist_quality", payload.aiAssistQuality);
        }
      }
      form.append("code", codeByPartRef.current[String(activePartTab)] || "");
      form.append("language", language);
      form.append("part_number", String(activePartTab));
      if (execResult) {
        form.append(
          "last_run_summary",
          `Passed: ${execResult.passed_tests}/${execResult.total_tests}\nStdout: ${execResult.stdout.slice(0, 300)}\nStderr: ${execResult.stderr.slice(0, 300)}`
        );
      }

      try {
        const resp = await customFetch(
          `/api/karat/sessions/${session.session_uid}/turn`,
          {
            method: "POST",
            body: form,
            signal: ctrl.signal,
          },
          true
        );
        await consumeSseStream(resp, (msg) =>
          handleSseEvent(msg.event, msg.data)
        );
      } catch (err) {
        if (!(err instanceof Error && err.name === "AbortError")) {
          toast.error(err instanceof Error ? err.message : "发送发言失败");
        }
        setAiStatus("idle");
      }
    },
    [
      activePartTab,
      customFetch,
      execResult,
      handleSseEvent,
      language,
      session.session_uid,
      stopAll,
    ]
  );

  const recorder = useVoiceRecorder({
    autoStopOnSilence: micMode === "vad" && autoStopEnabled,
    silenceDurationMs,
    onAutoStop: (res) => {
      sendCandidateTurn({ audio: res });
    },
    onNoSpeech: () => {
      toast("未检测到清晰人声，请靠近麦克风重试", { icon: "🎙️" });
    },
  });

  // Start session & trigger AI welcome once when entering a fresh session
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    (async () => {
      if (session.phase === "LOBBY") {
        const res = await customFetch(
          `/api/karat/sessions/${session.session_uid}/start`,
          { method: "POST" },
          true
        );
        if (res.ok) {
          const started: KaratSessionDetail = await res.json();
          setSession(started);
          setRemainingSec(started.remaining_seconds);
          if (started.unlocked_part >= 1) setActivePartTab(started.unlocked_part);
          if (started.transcript.length === 0) {
            sendProactiveEvent("SESSION_START");
          }
        }
      } else if (
        session.transcript.length === 0 &&
        session.phase !== "COMPLETED" &&
        session.phase !== "EVALUATING"
      ) {
        sendProactiveEvent("SESSION_START");
      }
    })();
  }, [customFetch, sendProactiveEvent, session.phase, session.session_uid, session.transcript.length]);

  // Countdown clock & time checkpoint nudges
  useEffect(() => {
    if (
      session.phase === "LOBBY" ||
      session.phase === "COMPLETED" ||
      session.phase === "EVALUATING"
    ) {
      return;
    }
    const id = setInterval(() => {
      setRemainingSec((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 300 && !firedCheckpointsRef.current.has("5min")) {
          firedCheckpointsRef.current.add("5min");
          sendProactiveEvent("TIME_CHECKPOINT", {
            note: "Only 5 minutes remaining. Wrap up current part soon.",
          });
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [sendProactiveEvent, session.phase]);

  // Think-aloud silence nudge during active coding (once per Part after 120s quiet)
  useEffect(() => {
    if (!session.phase.startsWith("CODING_")) return;
    const id = setInterval(() => {
      const quietMs = Date.now() - lastCandidateSpeechAtRef.current;
      if (
        quietMs >= 120_000 &&
        aiStatus === "idle" &&
        !recorder.isRecording &&
        !nudgedPartsRef.current.has(activePartTab)
      ) {
        nudgedPartsRef.current.add(activePartTab);
        sendProactiveEvent("SILENCE_NUDGE");
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [activePartTab, aiStatus, recorder.isRecording, sendProactiveEvent, session.phase]);

  // Debounced auto-save code snapshot every 20s when typing
  useEffect(() => {
    if (session.unlocked_part < 1) return;
    const timer = setTimeout(() => {
      customFetch(
        `/api/karat/sessions/${session.session_uid}/snapshot`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            part_number: activePartTab,
            language,
            code: currentCode,
            elapsed_seconds: elapsedSec,
          }),
        },
        false
      ).catch(() => {});
    }, 20_000);
    return () => clearTimeout(timer);
  }, [activePartTab, currentCode, customFetch, elapsedSec, language, session.session_uid, session.unlocked_part]);

  const handleBargeIn = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
    stopAll();
    setAiStatus("idle");
    setStreamingAiText("");
  }, [stopAll]);

  // Conflict-free keyboard shortcut Alt+M (M for Mic) for both VAD toggle & PTT hold
  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyM" && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (aiStatus === "transcribing" || aiStatus === "thinking") return;
        if (micMode === "ptt") {
          if (!recorder.isRecording) {
            if (aiStatus === "speaking") handleBargeIn();
            recorder.startRecording();
          }
        } else {
          // VAD mode: press Alt+M to start speaking or immediately finish & send
          if (recorder.isRecording) {
            const result = await recorder.stopRecording();
            if (result) sendCandidateTurn({ audio: result });
          } else {
            if (aiStatus === "speaking") handleBargeIn();
            recorder.startRecording();
          }
        }
      }
    };
    const onKeyUp = async (e: KeyboardEvent) => {
      if (
        micMode === "ptt" &&
        recorder.isRecording &&
        (e.code === "KeyM" || e.key === "Alt")
      ) {
        e.preventDefault();
        const result = await recorder.stopRecording();
        if (result) sendCandidateTurn({ audio: result });
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [aiStatus, handleBargeIn, micMode, recorder, sendCandidateTurn]);

  const handleLanguageChange = (newLang: KaratLanguage) => {
    markProgrammaticEdit(1500);
    setLanguage(newLang);
    if (activePartObj?.starter_code?.[newLang]) {
      const k = String(activePartTab);
      const currentStarter = activePartObj.starter_code[language] || "";
      if (!codeByPart[k] || codeByPart[k].trim() === currentStarter.trim()) {
        setCodeByPart((prev) => ({
          ...prev,
          [k]: activePartObj.starter_code[newLang],
        }));
      }
    }
  };

  const handleResetStarterCode = () => {
    if (!activePartObj?.starter_code?.[language]) return;
    markProgrammaticEdit(1500);
    // Note: intentionally preserve aiCodeQualityByPartRef so Reset cannot strip AI audit taint
    setCodeByPart((prev) => ({
      ...prev,
      [String(activePartTab)]: activePartObj.starter_code[language],
    }));
    toast("已重置当前 Part 初始模板代码");
  };

  const handleRunCode = async () => {
    lastCandidateSpeechAtRef.current = Date.now();
    setIsRunningCode(true);
    setConsoleTab("output");
    const aiCodeQuality = aiCodeQualityByPartRef.current[String(activePartTab)];
    try {
      const res = await customFetch(
        `/api/karat/sessions/${session.session_uid}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            part_number: activePartTab,
            language,
            code: currentCode,
            elapsed_seconds: elapsedSec,
            ai_assisted: Boolean(aiCodeQuality),
            ai_assist_quality: aiCodeQuality || null,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "代码执行失败");
        return;
      }
      setExecResult(data);
    } catch {
      toast.error("无法连接到代码执行沙箱");
    } finally {
      setIsRunningCode(false);
    }
  };

  const handleSubmitVisibleTests = async (
    overrideCode?: string,
    overrideAiQuality?: KaratAutopilotQuality
  ) => {
    const codeToSubmit =
      typeof overrideCode === "string" ? overrideCode : currentCode;
    const aiCodeQuality =
      overrideAiQuality || aiCodeQualityByPartRef.current[String(activePartTab)];
    lastCandidateSpeechAtRef.current = Date.now();
    setIsSubmittingTests(true);
    setConsoleTab("tests");
    try {
      const res = await customFetch(
        `/api/karat/sessions/${session.session_uid}/submit-part`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            part_number: activePartTab,
            language,
            code: codeToSubmit,
            elapsed_seconds: elapsedSec,
            ai_assisted: Boolean(aiCodeQuality),
            ai_assist_quality: aiCodeQuality || null,
          }),
        },
        true
      );
      const data: CodeExecutionResponse & { error?: string } = await res.json();
      if (!res.ok) {
        toast.error(data.error || "样例测试运行失败");
        return;
      }
      setExecResult(data);
      if (data.total_tests > 0 && data.passed_tests === data.total_tests) {
        toast.success(`Part ${activePartTab} 可见样例全部通过 (${data.passed_tests}/${data.total_tests})！`);
      } else {
        toast(`样例通过 ${data.passed_tests}/${data.total_tests}`, { icon: "🧪" });
      }
      // Notify AI Interviewer so it reacts naturally (unlocks next part / wraps up / helps debug)
      sendProactiveEvent("PART_SUBMITTED", {
        passed_tests: data.passed_tests,
        total_tests: data.total_tests,
        stdout: data.stdout,
        stderr: data.stderr,
      });
    } catch {
      toast.error("样例测试执行异常");
    } finally {
      setIsSubmittingTests(false);
    }
  };

  const requestAdminAutopilot = async (
    action: KaratAutopilotAction
  ): Promise<KaratAdminAutopilotResponse | null> => {
    const res = await customFetch(
      `/api/karat/sessions/${session.session_uid}/admin/autopilot`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          quality: autopilotQuality,
          part_number: activePartTab,
          language,
          current_code: currentCode,
        }),
      },
      true
    );
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || data.message || "AI 辅助答题生成失败");
      return null;
    }
    return data as KaratAdminAutopilotResponse;
  };

  const handleAutopilotAnswer = async () => {
    if (autopilotBusy) return;
    if (aiStatus === "transcribing" || aiStatus === "thinking") {
      return;
    }
    setAutopilotBusy("answer_send");
    try {
      if (aiStatus === "speaking") {
        handleBargeIn();
      }
      const result = await requestAdminAutopilot("answer");
      if (!result?.answer_text) return;
      if (result.explanation) {
        toast(`${result.explanation}（已记 AI 标记）`, { icon: "🤖" });
      }
      setTextInput("");
      await sendCandidateTurn({
        text: result.answer_text,
        aiAssisted: true,
        aiAssistQuality: result.quality,
      });
    } catch {
      toast.error("AI 辅助答题请求异常");
    } finally {
      setAutopilotBusy(null);
    }
  };

  const handleAutopilotCode = async () => {
    if (autopilotBusy || isSubmittingTests || session.unlocked_part < 1) return;
    setAutopilotBusy("code_run");
    try {
      const result = await requestAdminAutopilot("code");
      if (!result?.code) return;
      const partKey = String(activePartTab);
      markProgrammaticEdit(2000);
      aiCodeQualityByPartRef.current[partKey] = result.quality;
      setAiAssistedParts((prev) =>
        prev.includes(activePartTab) ? prev : [...prev, activePartTab]
      );
      codeByPartRef.current = {
        ...codeByPartRef.current,
        [partKey]: result.code,
      };
      setCodeByPart((prev) => ({
        ...prev,
        [partKey]: result.code!,
      }));
      toast(
        result.explanation
          ? `${result.explanation}（本 Part 已永久记 AI 代码标记）`
          : `已生成 Part ${activePartTab}（${
              autopilotQuality === "correct"
                ? "正确"
                : autopilotQuality === "partial"
                  ? "部分正确"
                  : "错误/不会"
            }）AI 参考代码并开始跑测`,
        { icon: "🤖" }
      );
      await handleSubmitVisibleTests(result.code, result.quality);
    } catch {
      toast.error("AI 参考代码生成异常");
    } finally {
      setAutopilotBusy(null);
    }
  };

  const handleManualSkipStage = () => {
    const ok = window.confirm(
      "正常考试流程由 AI 面试官自动把控推进（聊完思路直接在右侧写代码，跑通 Run Sample Tests 后即自动推进下一环节）。\n\n确定要手动跳过当前环节吗？"
    );
    if (!ok) return;
    sendProactiveEvent("ADVANCE_PHASE");
  };

  const handleFinishAndEvaluate = async () => {
    if (isFinishing) return;
    const confirmed = window.confirm(
      "确定结束本次 Karat 模拟考试并进入 AI 评级与英语复盘吗？提交后将自动运行全部隐藏测试用例。"
    );
    if (!confirmed) return;

    handleBargeIn();
    recorder.cancelRecording();
    await telemetry.flushNow(false);
    setIsFinishing(true);
    setEvalMessage("正在提交最终代码并运行全部隐藏测试用例...");

    try {
      const res = await customFetch(
        `/api/karat/sessions/${session.session_uid}/finish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            latest_code_by_part: codeByPartRef.current,
            language,
            elapsed_seconds: elapsedSec,
            abandoned: false,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "交卷失败");
        setIsFinishing(false);
        return;
      }

      const taskId = data.task_id;
      if (!taskId) {
        router.push(`/karat/report/${session.session_uid}`);
        return;
      }

      setEvalMessage(
        "AI 考官正在综合评估隐藏用例、代码质量与沟通表现（约 15–30 秒）..."
      );
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const pollRes = await customFetch(`/api/karat/task/${taskId}`, {}, true);
        if (!pollRes.ok) continue;
        const pollData = await pollRes.json();
        if (pollData.status === "COMPLETED") {
          router.push(`/karat/report/${session.session_uid}`);
          return;
        }
        if (pollData.status === "FAILED") {
          toast.error(`评估失败：${pollData.error || "未知错误"}`);
          setIsFinishing(false);
          return;
        }
      }
      router.push(`/karat/report/${session.session_uid}`);
    } catch {
      toast.error("交卷评估过程出错，请稍后在历史记录中查看");
      setIsFinishing(false);
    }
  };

  const handleTextSend = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = textInput.trim();
    if (!msg) return;
    setTextInput("");
    sendCandidateTurn({ text: msg });
  };

  const isExamMode = session.mode === "exam";
  const isDebugModify = session.coding_style === "debug_modify";
  const timeDanger = remainingSec <= 300;
  const timeWarn = remainingSec <= 600 && !timeDanger;

  const phaseSteps = useMemo(() => {
    const steps: { key: string; label: string; partNum?: number }[] = [];
    if (session.total_discussions > 0 || session.phase === "DISCUSSION") {
      steps.push({ key: "DISCUSSION", label: "Discussion" });
    }
    const partCount = Math.max(1, session.total_parts || 1);
    for (let p = 1; p <= partCount; p += 1) {
      steps.push({
        key: `CODING_P${p}`,
        label: partCount === 1 ? "Coding" : `Part ${p}`,
        partNum: p,
      });
    }
    steps.push({ key: "WRAP_UP", label: "Wrap-Up" });
    return steps;
  }, [session.phase, session.total_discussions, session.total_parts]);

  const caseResultByName = useMemo(() => {
    const map: Record<string, { passed: boolean }> = {};
    for (const c of execResult?.cases || []) {
      map[c.name] = { passed: c.passed };
    }
    return map;
  }, [execResult]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-950 text-slate-100 select-none">
      {/* Top Bar: Karat Studio Header */}
      <header className="min-h-16 py-2 shrink-0 border-b border-slate-800 bg-slate-900/95 px-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/karat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="返回大厅"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm font-semibold tracking-wide">
              KARAT STUDIO
            </span>
            <span className="font-semibold text-base truncate max-w-[260px]">
              {session.question_title}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-sm font-medium border ${
                isZh
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
              }`}
            >
              {isZh ? "中文模拟" : "EN 全英文"}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-sm font-medium border ${
                isExamMode
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : "bg-sky-500/15 text-sky-300 border-sky-500/30"
              }`}
            >
              {isExamMode ? "Exam 全真模式" : "Practice 训练模式"}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-sm font-medium border ${
                isDebugModify
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
              title={
                isDebugModify
                  ? "本场抽中「已有代码排错与改造」题型：编辑器预置含缺陷代码，需先读码排错再修复"
                  : `本场抽中「从零实现」题型：从空白模板完成本场 ${Math.max(1, session.total_parts || 1)} 道代码题`
              }
            >
              {isDebugModify ? "排错与改造" : "从零实现"}
            </span>
          </div>
        </div>

        {/* Phase Stepper (Dynamically sized to 1~3 coding parts) */}
        <div className="hidden xl:flex items-center gap-1.5 text-sm">
          {phaseSteps.map((step, i) => {
            const active = session.phase === step.key;
            const passed =
              (step.key === "DISCUSSION" && session.unlocked_part >= 1) ||
              (step.partNum !== undefined &&
                (session.unlocked_part > step.partNum ||
                  session.phase === "WRAP_UP"));
            return (
              <React.Fragment key={step.key}>
                <span
                  className={`px-2.5 py-1 rounded-full font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-500/30"
                      : passed
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {step.label}
                </span>
                {i < phaseSteps.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Clock & Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* AI Voice State Indicator */}
          <div
            className={`hidden md:flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${
              aiStatus === "speaking"
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : aiStatus === "thinking" || aiStatus === "transcribing"
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                  : "bg-slate-800 border-slate-700 text-slate-400"
            }`}
          >
            {aiStatus === "speaking" ? (
              <>
                <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                IE Speaking...
              </>
            ) : aiStatus === "transcribing" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Transcribing...
              </>
            ) : aiStatus === "thinking" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                IE Thinking...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                IE Listening
              </>
            )}
          </div>

          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-sm font-bold border ${
              timeDanger
                ? "bg-rose-500/20 border-rose-500/50 text-rose-300 animate-pulse"
                : timeWarn
                  ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                  : "bg-slate-800 border-slate-700 text-slate-100"
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatClock(remainingSec)}
          </div>

          <button
            type="button"
            onClick={() => setAutopilotOpen((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-sm font-semibold border flex items-center gap-1.5 transition ${
              autopilotOpen
                ? "bg-amber-500 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/30"
                : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40"
            }`}
            title="练习卡壳时可开启 AI 辅助答题生成参考回复或参考代码（所有 AI 生成内容都会自动打上 AI 标记用于复盘与审计）"
          >
            <Bot className="w-4 h-4" />
            AI辅助答题
          </button>

          <button
            onClick={() => sendProactiveEvent("REQUEST_HINT")}
            disabled={aiStatus !== "idle"}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm text-amber-300 border border-slate-700 flex items-center gap-1 transition"
            title="向面试官请求轻量提示（会计入 Hint 次数）"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Hint ({session.hint_count})
          </button>

          <button
            onClick={handleManualSkipStage}
            disabled={aiStatus !== "idle" || session.phase === "WRAP_UP"}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 text-sm text-slate-300 border border-slate-700 transition"
            title="正常流程由 AI 面试官自动推进；仅在你想主动跳过当前问答或当前编程题时点击"
          >
            跳过本环节
          </button>

          <button
            onClick={handleFinishAndEvaluate}
            disabled={isFinishing}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm transition"
          >
            <Flag className="w-3.5 h-3.5" />
            交卷评估
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* LEFT PANE: Problem Statement + Live Conversation */}
        <section className="w-full lg:w-[43%] h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col min-h-0 bg-slate-925">
          {/* Part Tabs */}
          <div className="min-h-12 py-1.5 shrink-0 px-3 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {session.phase === "DISCUSSION" && (
                <span className="px-3 py-1 rounded-md text-sm font-semibold bg-indigo-600/20 text-indigo-300 border border-indigo-500/30">
                  Discussion Q{session.discussion_index + 1}/{Math.max(1, session.total_discussions)}
                </span>
              )}
              {Array.from({ length: session.total_parts }, (_, idx) => idx + 1).map(
                (pNum) => {
                  const unlocked = pNum <= session.unlocked_part;
                  const active = unlocked && activePartTab === pNum;
                  return (
                    <button
                      key={pNum}
                      disabled={!unlocked}
                      onClick={() => setActivePartTab(pNum)}
                      className={`px-3 py-1 rounded-md text-sm font-medium flex items-center gap-1.5 transition ${
                        active
                          ? "bg-indigo-600 text-white"
                          : unlocked
                            ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            : "bg-slate-900 text-slate-600 cursor-not-allowed border border-slate-800"
                      }`}
                    >
                      {!unlocked && <Lock className="w-3 h-3" />}
                      Part {pNum}
                    </button>
                  );
                }
              )}
            </div>

            {!isExamMode && (
              <button
                onClick={() => setShowSubtitlesInPractice((v) => !v)}
                className="text-sm text-slate-400 hover:text-slate-200 underline shrink-0"
              >
                {showSubtitlesInPractice ? "隐藏字幕" : "显示字幕"}
              </button>
            )}
          </div>

          {/* Resizable Left Split Container: Top Prompt Area + Bottom Live Subtitles */}
          <div
            ref={leftSplitRef}
            className="flex-1 min-h-0 flex flex-col relative"
          >
            {/* Top Panel: Discussion / Coding Problem Statement */}
            <div
              onCopy={telemetry.handlePromptCopy}
              className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 select-text"
            >
              {session.unlocked_part === 0 ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-5 space-y-3">
                    <div className="text-sm uppercase tracking-wider text-indigo-300 font-semibold">
                      {isZh
                        ? "阶段一 · 专业技术问答（全中文流程模拟）"
                        : "Phase 1 · Technical Discussion (English Only)"}
                    </div>
                    <p className="text-base leading-relaxed text-slate-100">
                      {session.current_discussion_prompt ||
                        (isZh
                          ? "请仔细听取 Karat 面试官提问，并用中文清晰阐述你的技术方案与权衡。"
                          : "Listen carefully to the Karat Interview Engineer and answer in English.")}
                    </p>
                    <p className="text-sm text-slate-400">
                      {isZh
                        ? "答题技巧：先直奔核心结论，再解释具体落地方案，最后补充边界异常或性能权衡。"
                        : "Tip: Structure your spoken answer clearly — state the core issue first, explain your concrete fix, and mention trade-offs."}
                    </p>
                    <div className="pt-2 border-t border-indigo-500/20 text-sm text-emerald-300/90">
                      节奏说明：全程由 AI 面试官自动把控切题——直接开口回答即可，无需手动点击跳过按钮。
                    </div>
                  </div>
                </div>
              ) : activePartObj ? (
                <div className="space-y-4">
                  {isDebugModify ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-1.5 text-sm text-amber-100 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-300 shrink-0">
                        {isZh ? "排错改造：" : "Debug & Modify:"}
                      </span>
                      <span>
                        {isZh
                          ? "右侧已预置含缺陷代码，先跑 Sample Tests 定位问题再修复。"
                          : "Fix the pre-loaded buggy code on the right and pass Sample Tests."}
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-1.5 text-sm text-emerald-100 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-emerald-300 shrink-0">
                        {isZh ? "流程：" : "Flow:"}
                      </span>
                      <span>
                        {isZh
                          ? "简述思路 ➔ 右侧编码 ➔ 点 Run Sample Tests 验收。"
                          : "Share approach ➔ Code on the right ➔ Click Run Sample Tests."}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-white tracking-tight">
                      {activePartObj.title}
                    </h2>
                    {session.total_parts < 3 &&
                      activePartObj.source_part_number && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-sm font-medium shrink-0">
                          {isZh
                            ? `抽中变体 · Part ${activePartObj.source_part_number}`
                            : `Drawn Variant · Part ${activePartObj.source_part_number}`}
                        </span>
                      )}
                  </div>

                  {activePartObj.shared_context_markdown && (
                    <details
                      key={`ctx-${activePartObj.part_number}-${activePartObj.source_part_number}`}
                      open={Boolean(activePartObj.shared_context_auto_open)}
                      className="rounded-xl border border-sky-500/30 bg-sky-950/20 px-3.5 py-2.5 text-sm"
                    >
                      <summary className="cursor-pointer font-semibold text-sky-300 select-none">
                        {isZh
                          ? "公共背景与输入格式约定（本变体共用同场景基础设定，点击展开/收起）"
                          : "Shared Scenario & Input Schema Reference (Click to expand/collapse)"}
                      </summary>
                      <div className="mt-2.5 pt-2.5 border-t border-sky-500/20 prose prose-invert prose-sm max-w-none prose-pre:bg-slate-900 prose-pre:border prose-pre:border-slate-800 prose-code:text-sky-200 text-slate-300 leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {activePartObj.shared_context_markdown}
                        </ReactMarkdown>
                      </div>
                    </details>
                  )}

                  <div className="prose prose-invert prose-base max-w-none prose-pre:bg-slate-900 prose-pre:border prose-pre:border-slate-800 prose-code:text-emerald-300 prose-headings:text-slate-100 text-slate-200 leading-relaxed">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {activePartObj.prompt_markdown_en}
                    </ReactMarkdown>
                  </div>

                  {/* Visible Sample Test Cases & Expected Outputs (Real Karat CoderPad Style) */}
                  {(activePartObj.visible_tests?.length ?? 0) > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-emerald-300 tracking-wide">
                          {isZh
                            ? `样例测试用例与预期输出（共 ${activePartObj.visible_tests!.length} 组）`
                            : `Sample Test Cases & Expected Output (${activePartObj.visible_tests!.length})`}
                        </span>
                        <span className="text-sm text-slate-400">
                          {isZh
                            ? "Run Sample Tests 实际校验用例"
                            : "Verified by Run Sample Tests"}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {activePartObj.visible_tests!.map((tc, idx) => {
                          const fnName = activePartObj.entry_function?.[language] || "solution";
                          const runStatus = caseResultByName[tc.name];
                          return (
                            <div
                              key={`${tc.name}-${idx}`}
                              className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 space-y-2 text-sm"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono font-semibold shrink-0">
                                    #{idx + 1}
                                  </span>
                                  <span className="font-mono text-slate-200 font-medium truncate">
                                    {tc.name}
                                  </span>
                                  {tc.unordered && (
                                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                                      {isZh ? "顺序无关" : "Order-insensitive"}
                                    </span>
                                  )}
                                </div>
                                {runStatus && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold shrink-0 ${
                                      runStatus.passed
                                        ? "bg-emerald-500/15 text-emerald-300"
                                        : "bg-rose-500/15 text-rose-300"
                                    }`}
                                  >
                                    {runStatus.passed ? (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Passed
                                      </>
                                    ) : (
                                      <>
                                        <XCircle className="w-3.5 h-3.5" />
                                        Failed
                                      </>
                                    )}
                                  </span>
                                )}
                              </div>

                              {tc.mode === "function" && (
                                <div className="space-y-1">
                                  <div className="text-slate-400 font-medium">
                                    {isZh ? "输入调用：" : "Input Call:"}
                                  </div>
                                  <pre className="rounded-lg bg-slate-950 border border-slate-800/90 px-3 py-2 font-mono text-sm text-sky-200 overflow-x-auto whitespace-pre-wrap break-all">
                                    {formatFunctionCall(fnName, tc.args || [])}
                                  </pre>
                                </div>
                              )}

                              {tc.mode === "script" && tc.script_snippet && (
                                <div className="space-y-1">
                                  <div className="text-slate-400 font-medium">
                                    {isZh ? "测试调用脚本：" : "Test Script:"}
                                  </div>
                                  <pre className="rounded-lg bg-slate-950 border border-slate-800/90 px-3 py-2 font-mono text-sm text-sky-200 overflow-x-auto whitespace-pre-wrap">
                                    {tc.script_snippet}
                                  </pre>
                                </div>
                              )}

                              {tc.mode === "sql" && tc.sql_setup_preview && (
                                <details className="rounded-lg bg-slate-950 border border-slate-800/90 px-3 py-2">
                                  <summary className="cursor-pointer text-slate-300 font-medium">
                                    {isZh
                                      ? "查看本用例建表与测试数据（SQL Fixture）"
                                      : "Inspect SQL Table Schema & Seed Data"}
                                  </summary>
                                  <pre className="mt-2 pt-2 border-t border-slate-800 font-mono text-sm text-sky-200 overflow-x-auto whitespace-pre-wrap">
                                    {tc.sql_setup_preview}
                                  </pre>
                                </details>
                              )}

                              <div className="space-y-1">
                                <div className="text-slate-400 font-medium">
                                  {isZh ? "预期输出：" : "Expected Output:"}
                                </div>
                                <pre className="rounded-lg bg-emerald-950/25 border border-emerald-500/25 px-3 py-2 font-mono text-sm text-emerald-200 overflow-x-auto whitespace-pre-wrap break-all">
                                  {formatTestValue(tc.expected)}
                                </pre>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Practice Mode English-to-English Glossary */}
                  {!isExamMode &&
                    Object.keys(activePartObj.glossary_en || {}).length > 0 && (
                      <div className="pt-3 border-t border-slate-800 space-y-2">
                        <div className="text-sm font-semibold text-sky-300 uppercase tracking-wide">
                          {isZh
                            ? "训练模式 · 关键术语速查（点击查看解释）"
                            : "Practice Mode · English Terminology Glossary (Click to inspect)"}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(activePartObj.glossary_en).map(
                            ([term, def]) => (
                              <button
                                key={term}
                                onClick={() =>
                                  setActiveGlossaryTerm(
                                    activeGlossaryTerm === term ? null : term
                                  )
                                }
                                className={`px-2.5 py-1 rounded-full text-sm border transition ${
                                  activeGlossaryTerm === term
                                    ? "bg-sky-500/20 border-sky-400 text-sky-200"
                                    : "bg-slate-900 border-slate-700 text-slate-300 hover:border-sky-500/50"
                                }`}
                                title={def}
                              >
                                {term}
                              </button>
                            )
                          )}
                        </div>
                        {activeGlossaryTerm &&
                          activePartObj.glossary_en[activeGlossaryTerm] && (
                            <div className="rounded-lg bg-sky-950/40 border border-sky-500/30 p-3 text-sm text-sky-100">
                              <span className="font-semibold">
                                {activeGlossaryTerm}:
                              </span>{" "}
                              {activePartObj.glossary_en[activeGlossaryTerm]}
                            </div>
                          )}
                      </div>
                    )}
                </div>
              ) : null}
            </div>

            {/* Bottom Panel: Exam Mode Notice OR Resizable Live Subtitles */}
            {isExamMode ? (
              <div className="shrink-0 border-t border-slate-800 bg-slate-900/70 px-4 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                    Live Interview Audio Log
                  </span>
                  <span className="flex items-center gap-1 text-sm text-rose-300">
                    <EyeOff className="w-3.5 h-3.5" />
                    Exam Mode: 实时字幕已隐藏
                  </span>
                </div>
                <div className="text-sm text-slate-400 flex items-start gap-2.5 leading-relaxed">
                  <Volume2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    {isZh ? (
                      <>
                        全真模拟模式已隐藏实时字幕，以模拟真实考场纯语音沟通。若未听清，可直接说{" "}
                        <span className="text-slate-200 font-medium">
                          &quot;不好意思，可以再重复一遍吗？&quot;
                        </span>{" "}
                        — 完整逐字稿将在考后报告中解锁。
                      </>
                    ) : (
                      <>
                        全真模拟模式已隐藏实时字幕，以锻炼真实 Karat 英文听力。若未听清，可直接开口说{" "}
                        <span className="text-slate-200 font-medium">
                          &quot;Could you please repeat that?&quot;
                        </span>{" "}
                        — 完整逐字稿和口语诊断将在考后报告中解锁。
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : showSubtitlesInPractice ? (
              (() => {
                const defaultTranscriptRatio =
                  session.unlocked_part === 0 ? 58 : 38;
                const effectiveTranscriptRatio =
                  transcriptHeightRatio ?? defaultTranscriptRatio;
                const isExpanded = effectiveTranscriptRatio >= 62;
                return (
                  <>
                    {/* Draggable Horizontal Resize Handle (Prompt ⇕ Live Subtitles) */}
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      aria-label="上下拖动调节题目区与实时字幕高度比例"
                      title="上下拖动调节题目与字幕窗口高度比例（双击重置默认比例）"
                      onPointerDown={handleTranscriptSplitterPointerDown}
                      onPointerMove={handleTranscriptSplitterPointerMove}
                      onPointerUp={handleTranscriptSplitterPointerUp}
                      onPointerCancel={handleTranscriptSplitterPointerUp}
                      onDoubleClick={() => updateTranscriptRatio(null)}
                      className={`h-2.5 shrink-0 cursor-row-resize group flex items-center justify-center border-y transition-colors touch-none ${
                        isResizingTranscript
                          ? "bg-indigo-500/30 border-indigo-400"
                          : "bg-slate-900 border-slate-800 hover:bg-indigo-500/20 hover:border-indigo-500/50"
                      }`}
                    >
                      <span
                        className={`w-12 h-1 rounded-full transition-colors ${
                          isResizingTranscript
                            ? "bg-indigo-300"
                            : "bg-slate-600 group-hover:bg-indigo-400"
                        }`}
                      />
                    </div>

                    {/* Full-Height Resizable Live Subtitles Panel */}
                    <div
                      style={{ height: `${effectiveTranscriptRatio}%` }}
                      className="min-h-[140px] shrink-0 bg-slate-950/75 flex flex-col"
                    >
                      <div className="min-h-10 py-1.5 px-4 border-b border-slate-800/90 bg-slate-900/50 flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                            Live Interview Audio Log
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-sm font-mono">
                            {transcript.length} 条
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateTranscriptRatio(
                              isExpanded ? defaultTranscriptRatio : 70
                            )
                          }
                          className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white flex items-center gap-1 text-sm transition"
                          title={
                            isExpanded
                              ? "还原字幕默认高度"
                              : "放大字幕区域查看完整对话"
                          }
                        >
                          {isExpanded ? (
                            <>
                              <Minimize2 className="w-3.5 h-3.5" />
                              <span>还原</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3.5 h-3.5" />
                              <span>展开</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5 select-text">
                        {transcript.length === 0 && !streamingAiText ? (
                          <p className="text-sm text-slate-500">
                            面试官开场后，对话字幕将实时显示在这里…
                          </p>
                        ) : (
                          transcript.map((turn) => (
                            <div
                              key={`${turn.seq}-${turn.role}`}
                              className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                                turn.role === "interviewer"
                                  ? "bg-slate-900 border border-slate-800 text-slate-200"
                                  : "bg-indigo-950/50 border border-indigo-500/30 text-indigo-100 ml-6"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-1">
                                <span className="flex items-center gap-2 uppercase tracking-wide opacity-80">
                                  <span>
                                    {turn.role === "interviewer"
                                      ? "Karat Interview Engineer"
                                      : "You"}
                                  </span>
                                  {turn.ai_assisted && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-sm font-semibold normal-case tracking-normal text-amber-200">
                                      <Bot className="w-3.5 h-3.5" />
                                      AI辅助
                                      {formatAiAssistQuality(
                                        turn.ai_assist_quality
                                      )
                                        ? ` · ${formatAiAssistQuality(
                                            turn.ai_assist_quality
                                          )}`
                                        : ""}
                                    </span>
                                  )}
                                </span>
                                <span className="opacity-70">
                                  {formatClock(turn.elapsed_seconds)}
                                </span>
                              </div>
                              <p>{turn.text}</p>
                            </div>
                          ))
                        )}
                        {streamingAiText && (
                          <div className="rounded-lg px-3.5 py-2.5 text-sm leading-relaxed bg-slate-900 border border-emerald-500/30 text-emerald-100">
                            <div className="text-sm uppercase tracking-wide mb-1 text-emerald-400">
                              Karat Interview Engineer (speaking...)
                            </div>
                            <p>{streamingAiText}</p>
                          </div>
                        )}
                        <div ref={transcriptEndRef} />
                      </div>
                    </div>
                  </>
                );
              })()
            ) : null}
          </div>
        </section>

        {/* RIGHT PANE: Monaco Editor + Console */}
        <section className="w-full lg:w-[57%] h-1/2 lg:h-full flex flex-col min-h-0 bg-[#1e1e1e]">
          {/* Editor Toolbar */}
          <div className="min-h-12 py-1.5 shrink-0 px-3 border-b border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-400" />
              <select
                aria-label={isZh ? "编程语言" : "Programming language"}
                value={language}
                onChange={(e) =>
                  handleLanguageChange(e.target.value as KaratLanguage)
                }
                className="bg-slate-800 border border-slate-700 text-slate-100 text-sm rounded-md px-2.5 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {session.supported_languages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang.toUpperCase()}
                  </option>
                ))}
              </select>
              <button
                onClick={handleResetStarterCode}
                disabled={session.unlocked_part < 1}
                className="px-2 py-1 rounded text-sm text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 transition"
                title={
                  isDebugModify
                    ? "重置为当前 Part 初始预置代码（带缺陷原版）"
                    : "重置当前 Part 模板代码"
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              {aiAssistedParts.includes(activePartTab) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-sm font-medium">
                  <Bot className="w-3.5 h-3.5" />
                  Part {activePartTab} 已记 AI 标记
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRunCode}
                disabled={isRunningCode || session.unlocked_part < 1}
                className="px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-sm font-medium text-slate-100 flex items-center gap-1.5 transition"
              >
                {isRunningCode ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                )}
                Run Code
              </button>
              <button
                onClick={() => handleSubmitVisibleTests()}
                disabled={isSubmittingTests || session.unlocked_part < 1}
                className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-sm font-semibold text-white flex items-center gap-1.5 transition"
              >
                {isSubmittingTests ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Run Sample Tests
              </button>
            </div>
          </div>

          {/* Resizable Editor + Console Split Container */}
          <div
            ref={editorSplitRef}
            className="flex-1 min-h-0 flex flex-col relative"
          >
            {/* Monaco Code Editor */}
            <div className="flex-1 min-h-0 relative">
              {isResizingConsole && (
                <div className="absolute inset-0 z-20 cursor-row-resize" />
              )}
              {session.unlocked_part < 1 && (
                <div className="absolute inset-0 z-10 bg-slate-950/75 backdrop-blur-[1px] flex flex-col items-center justify-center text-center p-6">
                  <Lock className="w-8 h-8 text-indigo-400 mb-3" />
                  <p className="text-base font-semibold text-white">
                    {isZh
                      ? "代码编辑器将在技术问答结束后自动解锁"
                      : "Coding Editor Unlocks Automatically After Technical Discussion"}
                  </p>
                  <p className="text-sm text-slate-400 mt-1.5 max-w-md leading-relaxed">
                    {isZh
                      ? "请先跟随 AI 面试官完成口语技术问答，问答结束后面试官会自动为你解锁 Part 1 题干与编辑器（如需提前跳过也可点右上角「跳过本环节」）。"
                      : "Complete the spoken technical discussion with your Karat IE first—Part 1 and this editor will unlock automatically as soon as discussion finishes."}
                  </p>
                </div>
              )}
              <MonacoEditor
                height="100%"
                language={monacoLanguage(language)}
                theme="vs-dark"
                value={currentCode}
                onMount={(ed) => {
                  monacoCleanupRef.current?.();
                  monacoCleanupRef.current = telemetry.attachMonacoEditor(ed);
                }}
                onChange={(val) =>
                  setCodeByPart((prev) => ({
                    ...prev,
                    [String(activePartTab)]: val ?? "",
                  }))
                }
                options={{
                  minimap: { enabled: false },
                  fontSize: 15,
                  tabSize: 4,
                  automaticLayout: true,
                  quickSuggestions: false,
                  suggestOnTriggerCharacters: false,
                  parameterHints: { enabled: false },
                  inlineSuggest: { enabled: false },
                  wordWrap: "on",
                  scrollBeyondLastLine: false,
                  padding: { top: 12 },
                }}
              />
            </div>

            {/* Draggable Horizontal Resize Handle */}
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="上下拖动调节代码编辑区与控制台高度比例"
              title="上下拖动调节代码区与控制台大小（双击重置默认比例）"
              onPointerDown={handleSplitterPointerDown}
              onPointerMove={handleSplitterPointerMove}
              onPointerUp={handleSplitterPointerUp}
              onPointerCancel={handleSplitterPointerUp}
              onDoubleClick={() => updateConsoleRatio(30)}
              className={`h-2.5 shrink-0 cursor-row-resize group flex items-center justify-center border-y transition-colors touch-none ${
                isResizingConsole
                  ? "bg-indigo-500/30 border-indigo-400"
                  : "bg-slate-900 border-slate-800 hover:bg-indigo-500/20 hover:border-indigo-500/50"
              }`}
            >
              <span
                className={`w-12 h-1 rounded-full transition-colors ${
                  isResizingConsole
                    ? "bg-indigo-300"
                    : "bg-slate-600 group-hover:bg-indigo-400"
                }`}
              />
            </div>

            {/* Bottom Console Output & Test Results */}
            <div
              style={{ height: `${consoleHeightRatio}%` }}
              className="min-h-[110px] shrink-0 bg-slate-950 flex flex-col"
            >
              <div className="min-h-10 py-1.5 px-3 border-b border-slate-800 flex items-center justify-between gap-2 text-sm shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setConsoleTab("output")}
                    className={`flex items-center gap-1 font-medium ${
                      consoleTab === "output" ? "text-white" : "text-slate-500"
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    Console Output
                  </button>
                  <button
                    onClick={() => setConsoleTab("tests")}
                    className={`flex items-center gap-1 font-medium ${
                      consoleTab === "tests" ? "text-white" : "text-slate-500"
                    }`}
                  >
                    Sample Tests
                    {execResult && execResult.total_tests > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-sm ${
                          execResult.passed_tests === execResult.total_tests
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {execResult.passed_tests}/{execResult.total_tests}
                      </span>
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  {execResult && (
                    <span className="text-sm text-slate-400 font-mono">
                      {execResult.runtime_ms}ms · exit {execResult.exit_code}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateConsoleRatio(consoleHeightRatio >= 52 ? 30 : 62)
                    }
                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white flex items-center gap-1 text-sm transition"
                    title={
                      consoleHeightRatio >= 52
                        ? "还原控制台默认高度"
                        : "放大控制台查看完整报错输出"
                    }
                  >
                    {consoleHeightRatio >= 52 ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>还原</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>展开</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 font-mono text-sm select-text">
                {!execResult ? (
                  <p className="text-slate-500">
                    Click &quot;Run Code&quot; to execute your script with print/console.log debugging, or &quot;Run Sample Tests&quot; to verify Part {activePartTab} assertions.
                  </p>
                ) : consoleTab === "output" ? (
                  <div className="space-y-2">
                    {execResult.timed_out && (
                      <div className="text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Execution timed out!
                      </div>
                    )}
                    {execResult.stdout && (
                      <pre className="whitespace-pre-wrap text-slate-200">
                        {execResult.stdout}
                      </pre>
                    )}
                    {execResult.stderr && (
                      <pre className="whitespace-pre-wrap text-rose-400">
                        {execResult.stderr}
                      </pre>
                    )}
                    {!execResult.stdout && !execResult.stderr && (
                      <span className="text-slate-500">(No output)</span>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {execResult.cases.length === 0 ? (
                      <span className="text-slate-500">
                        No structured test results yet. Click &quot;Run Sample Tests&quot;.
                      </span>
                    ) : (
                      execResult.cases.map((c) => (
                        <div
                          key={c.name}
                          className={`rounded px-2.5 py-1.5 border ${
                            c.passed
                              ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-200"
                              : "bg-rose-950/30 border-rose-500/30 text-rose-200"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 font-semibold">
                              {c.passed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-rose-400" />
                              )}
                              {c.name}
                            </span>
                            <span className="text-sm opacity-70">
                              {c.runtime_ms}ms
                            </span>
                          </div>
                          {!c.passed && (
                            <div className="mt-1 text-sm space-y-0.5 text-slate-300">
                              {c.error ? (
                                <div className="text-rose-300 whitespace-pre-wrap">
                                  {c.error}
                                </div>
                              ) : (
                                <>
                                  <div>Expected: {c.expected}</div>
                                  <div>Actual: {c.actual}</div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Open AI-Assisted Practice ("AI辅助答题") Strip — All generated answers/code carry server-side AI audit tags */}
      {autopilotOpen && (
        <div className="shrink-0 border-t border-amber-500/40 bg-amber-950/35 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-200 text-sm font-bold shrink-0">
              <Bot className="w-4 h-4 text-amber-300" />
              AI辅助答题
            </span>
            <span className="text-sm text-amber-200/80 hidden 2xl:inline">
              使用后将自动打上 AI 标记用于复盘与审计
            </span>

            {/* 3-Tier Candidate Quality Selector */}
            <div className="inline-flex rounded-lg bg-slate-900/90 p-0.5 border border-slate-700 text-sm">
              <button
                type="button"
                onClick={() => setAutopilotQuality("correct")}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  autopilotQuality === "correct"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
                title="高分候选人表现：覆盖核心要点 / 输出最优全通代码"
              >
                正确回答
              </button>
              <button
                type="button"
                onClick={() => setAutopilotQuality("partial")}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  autopilotQuality === "partial"
                    ? "bg-amber-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
                title="中等候选人表现：方向大致对但漏边界或非最优，便于测追问与扣分"
              >
                部分正确
              </button>
              <button
                type="button"
                onClick={() => setAutopilotQuality("wrong")}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  autopilotQuality === "wrong"
                    ? "bg-rose-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
                title="卡壳/答错表现：回答跑偏或坦诚不知道 / 生成失败代码，便于测提示与低档评级"
              >
                错误 / 不知道
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutopilotAnswer}
              disabled={
                Boolean(autopilotBusy) ||
                aiStatus === "transcribing" ||
                aiStatus === "thinking"
              }
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-sm flex items-center gap-1.5 transition"
              title="AI 按所选档位生成回答并直接发送给面试官（自动写入 AI 审计标记）"
            >
              {autopilotBusy === "answer_send" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bot className="w-4 h-4" />
              )}
              AI 代答并发送
            </button>

            <button
              type="button"
              onClick={handleAutopilotCode}
              disabled={
                Boolean(autopilotBusy) ||
                isSubmittingTests ||
                session.unlocked_part < 1
              }
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-sm flex items-center gap-1.5 transition"
              title="AI 按所选档位生成当前 Part 参考代码并立即跑样例测试（本 Part 将永久打上 AI 审计标记）"
            >
              {autopilotBusy === "code_run" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Rocket className="w-4 h-4" />
              )}
              AI 代写并跑测试
            </button>
          </div>
        </div>
      )}

      {/* Bottom Voice Control Dock */}
      <footer className="min-h-[72px] py-2 shrink-0 border-t border-slate-800 bg-slate-900 px-4 flex flex-wrap items-center justify-between gap-4">
        {/* Mic Mode Switch + Configurable Auto-Stop Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-sm">
            <button
              onClick={() => setMicMode("vad")}
              className={`px-2.5 py-1 rounded-md transition ${
                micMode === "vad"
                  ? "bg-emerald-600 text-white font-medium"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="默认推荐：点击或按 Alt+M 开口；支持自动静音停或手动点击发送"
            >
              点击发言
            </button>
            <button
              onClick={() => setMicMode("ptt")}
              className={`px-2.5 py-1 rounded-md transition ${
                micMode === "ptt"
                  ? "bg-indigo-600 text-white font-medium"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="按住按钮或按住 Alt+M 说话，松开即发送"
            >
              按住发言 PTT
            </button>
          </div>

          {micMode === "vad" && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 border border-slate-700 px-2 py-0.5 text-sm">
              <button
                type="button"
                onClick={handleToggleAutoStop}
                className={`px-2 py-0.5 rounded-md font-medium transition ${
                  autoStopEnabled
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                    : "bg-slate-700/80 text-slate-300 border border-slate-600"
                }`}
                title={
                  autoStopEnabled
                    ? "已开启静音自动停：说完停顿指定秒数后自动发送，点击可切换为纯手动点停"
                    : "已关闭自动停：思考卡壳不会误发送，说完后手动点击按钮或按 Alt+M 发送"
                }
              >
                {autoStopEnabled ? "自动停：开" : "自动停：关"}
              </button>

              {autoStopEnabled && (
                <select
                  aria-label="静音自动发送等待时长"
                  value={silenceDurationMs}
                  onChange={(e) => handleChangeSilenceMs(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-0.5 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  title="说话停顿多久后自动发送"
                >
                  <option value={2500}>停顿 2.5s</option>
                  <option value={3500}>停顿 3.5s</option>
                  <option value={5000}>停顿 5.0s</option>
                </select>
              )}
            </div>
          )}
        </div>

        {/* Center Primary Mic Control + Barge-in */}
        <div className="flex items-center gap-3">
          {micMode === "ptt" ? (
            <button
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (aiStatus === "speaking") handleBargeIn();
                recorder.startRecording();
              }}
              onPointerUp={async () => {
                const res = await recorder.stopRecording();
                if (res) sendCandidateTurn({ audio: res });
              }}
              onPointerCancel={async () => {
                if (recorder.isRecording) {
                  const res = await recorder.stopRecording();
                  if (res) sendCandidateTurn({ audio: res });
                }
              }}
              disabled={aiStatus === "transcribing" || aiStatus === "thinking"}
              className={`px-5 py-2.5 rounded-full font-semibold text-sm flex items-center gap-2.5 transition shadow-lg ${
                recorder.isRecording
                  ? "bg-rose-600 text-white ring-4 ring-rose-500/30 scale-[1.02]"
                  : "bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40"
              }`}
            >
              {recorder.isRecording ? (
                <>
                  <Mic className="w-4 h-4 animate-pulse" />
                  <span>正在录音 · 松开发送</span>
                  <MicVolumeBars level={recorder.micLevel} />
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>按住发言 / Alt+M</span>
                </>
              )}
            </button>
          ) : (
            <button
              onClick={async () => {
                if (recorder.isRecording) {
                  const res = await recorder.stopRecording();
                  if (res) sendCandidateTurn({ audio: res });
                } else {
                  if (aiStatus === "speaking") handleBargeIn();
                  recorder.startRecording();
                }
              }}
              disabled={aiStatus === "transcribing" || aiStatus === "thinking"}
              className={`px-5 py-2.5 rounded-full font-semibold text-sm flex items-center gap-2.5 transition shadow-lg ${
                recorder.isRecording
                  ? "bg-rose-600 text-white ring-4 ring-rose-500/30"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40"
              }`}
            >
              {recorder.isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {autoStopEnabled
                      ? recorder.silenceRemainingMs !== null
                        ? `静默 ${(recorder.silenceRemainingMs / 1000).toFixed(1)}s 自动发 · 点击立发`
                        : "聆听中 · 点击立即发送"
                      : "录音中（手动停）· 点击发送"}
                  </span>
                  <MicVolumeBars level={recorder.micLevel} />
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>
                    {isZh
                      ? "点击开始中文回答 / Alt+M"
                      : "点击开始英文回答 / Alt+M"}
                  </span>
                </>
              )}
            </button>
          )}

          {(aiStatus === "speaking" || aiStatus === "thinking") && (
            <button
              onClick={handleBargeIn}
              className="px-3 py-2 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm text-rose-300 flex items-center gap-1.5 transition"
              title="立即打断面试官语音"
            >
              <VolumeX className="w-3.5 h-3.5" />
              打断
            </button>
          )}

          {recorder.micError && (
            <span className="text-sm text-rose-400 flex items-center gap-1 max-w-[200px] truncate">
              <MicOff className="w-3.5 h-3.5 shrink-0" />
              {recorder.micError}
            </span>
          )}
        </div>

        {/* Right: Fallback English Text Input */}
        <form
          onSubmit={handleTextSend}
          className="hidden md:flex items-center gap-1.5 w-72 shrink-0"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onPaste={telemetry.handleTextInputPaste}
            placeholder={
              isZh ? "文字输入兜底（中文）..." : "Text fallback (English)..."
            }
            disabled={aiStatus === "transcribing" || aiStatus === "thinking"}
            className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!textInput.trim() || aiStatus === "transcribing" || aiStatus === "thinking"}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-indigo-400 border border-slate-700"
            title="发送英文文本"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </footer>

      {/* Evaluating Modal */}
      {isFinishing && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-6 text-center space-y-4 shadow-2xl">
            <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mx-auto" />
            <h3 className="text-lg font-bold text-white">
              正在生成 Karat 评级与英文复盘报告
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {evalMessage}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
