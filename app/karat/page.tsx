"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Globe,
  Headphones,
  History,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  UserCircle2,
  Wand2,
} from "lucide-react";

import UserHeaderActions from "@/components/common/UserHeaderActions";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import { useFetch } from "@/context/FetchContext";
import { useVoiceRecorder } from "@/components/karat/hooks/useVoiceRecorder";
import { useKaratSessionCreation } from "@/components/karat/hooks/useKaratSessionCreation";
import KaratCandidateProfileModal from "@/components/karat/KaratCandidateProfileModal";
import { hasRequiredKaratProfile } from "@/components/karat/KaratProfileFields";
import KaratSessionQuotaNotice from "@/components/karat/KaratSessionQuotaNotice";
import { InfoTooltip, KaratTooltip } from "@/components/karat/KaratTooltip";
import {
  KaratAccent,
  KaratCodingStylePreference,
  KaratCreateSessionRequest,
  KaratDomain,
  KaratHistoryItem,
  KaratInterviewLanguage,
  KaratLanguage,
  KaratLevel,
  KaratMode,
  KaratOptionsResponse,
  KaratProfileOverviewResponse,
  KaratSpeechRate,
  KaratTemplateType,
  KaratUserProfileData,
} from "@/interfaces/karat";

// 内测期间，配置页只开放单题模板。
const BETA_TEMPLATE: KaratTemplateType = "coding_1";
const GENERATION_TIMEOUT_MS = 10 * 60 * 1000;

function recommendationBadgeStyle(rec?: string | null): string {
  switch (rec) {
    case "Fast Track":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "Invite to Next Round":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "Requires Further Review":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "Do Not Pursue":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
    default:
      return "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30";
  }
}

function LobbyMicBars({ level, active }: { level: number; active: boolean }) {
  const thresholds = [6, 16, 28, 44, 62, 78];
  const weights = [0.45, 0.7, 0.95, 1.0, 0.75, 0.5];
  return (
    <KaratTooltip
      content={active ? "麦克风实时拾音音量" : "点击左侧按钮测试麦克风拾音"}
      placement="top"
      className="inline-flex"
    >
      <div
        className="flex items-end gap-1 h-5 px-1"
        aria-label="麦克风实时音量"
      >
        {thresholds.map((th, idx) => {
          const lit = active && level >= th;
          const heightPct = lit
            ? Math.max(32, Math.min(100, Math.round(level * weights[idx] * 1.35)))
            : 22;
          return (
            <span
              key={idx}
              className={`w-1 rounded-full transition-all duration-75 ${
                lit
                  ? "bg-emerald-500 dark:bg-emerald-400"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>
    </KaratTooltip>
  );
}

function LobbyProfileButton({
  profile,
  profileLoaded,
  onOpen,
}: {
  profile: KaratUserProfileData | null;
  profileLoaded: boolean;
  onOpen: () => void;
}) {
  const isComplete = hasRequiredKaratProfile(profile);
  const buttonLabel = isComplete
    ? ["考生资料", profile?.real_name?.trim()].filter(Boolean).join(" · ")
    : profileLoaded
      ? "考生资料 / 关联SPM（待完善）"
      : "考生资料 / 关联SPM";
  const summary = [
    profile?.real_name,
    profile?.employee_id,
    profile?.department_name,
    profile?.spm_display_name && `SPM ${profile.spm_display_name}`,
  ].filter(Boolean).join(" · ");

  return (
    <KaratTooltip
      placement="bottom"
      title="考生资料与关联SPM"
      content={
        (isComplete && summary) ||
        "开考前请填写真实姓名与手机号；可选填工号、公司或部门，外部受邀候选人请关联直属上级 SPM。"
      }
      maxWidthClass="max-w-[min(90vw,290px)] wrap-anywhere"
    >
      <button
        type="button"
        aria-label="编辑考生资料与关联SPM"
        aria-haspopup="dialog"
        onClick={onOpen}
        className={`relative flex items-center gap-1.5 rounded-full border px-2 py-1.5 text-sm font-medium transition sm:px-3 sm:py-1 ${
          isComplete
            ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300"
            : profileLoaded
              ? "border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/15 dark:border-amber-400/35 dark:text-amber-300"
              : "border-slate-300/80 bg-slate-100 text-slate-700 hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        }`}
      >
        <UserCircle2 className="h-4 w-4 shrink-0" />
        <span className="lg:hidden">资料</span>
        <span className="hidden max-w-48 truncate lg:block xl:max-w-60">
          {buttonLabel}
        </span>
        {profileLoaded && !isComplete && (
          <span className="absolute top-0 right-0 h-2 w-2 rounded-full bg-amber-500" />
        )}
      </button>
    </KaratTooltip>
  );
}

export default function KaratLobbyPage() {
  const { customFetch } = useFetch();
  const { user } = useAuth();
  const { quotaNotice, updateQuota, creating, exhausted, banned, createSession } = useKaratSessionCreation();

  const [options, setOptions] = useState<KaratOptionsResponse | null>(null);
  const [history, setHistory] = useState<KaratHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingSet, setGeneratingSet] = useState(false);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [profileState, setProfileState] = useState<{
    userId: number;
    profile: KaratUserProfileData | null;
    loaded: boolean;
  } | null>(null);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [pendingExamPayload, setPendingExamPayload] =
    useState<KaratCreateSessionRequest | null>(null);
  const summaryTaskRef = useRef<{
    userId: number;
    promise: Promise<KaratUserProfileData | null>;
  } | null>(null);

  const profile =
    user && profileState?.userId === user.id ? profileState.profile : null;
  const profileLoaded = Boolean(
    user && profileState?.userId === user.id && profileState.loaded
  );

  useEffect(() => {
    if (!user?.id) {
      summaryTaskRef.current = null;
      return;
    }
    const userId = user.id;
    const controller = new AbortController();
    const { signal } = controller;
    const task: {
      userId: number;
      promise: Promise<KaratUserProfileData | null>;
    } = {
      userId,
      promise: Promise.resolve(null),
    };
    task.promise = (async (): Promise<KaratUserProfileData | null> => {
      try {
        const res = await customFetch("/api/karat/profile?include_options=false", {
          cache: "no-store",
          signal,
        });
        if (!res.ok) {
          if (!signal.aborted) {
            setProfileState((prev) =>
              prev?.userId === userId ? prev : { userId, profile: null, loaded: true }
            );
          }
          return null;
        }
        const summary: KaratProfileOverviewResponse = await res.json();
        if (!signal.aborted && summary?.profile?.user_id === userId) {
          setProfileState((prev) =>
            prev?.userId === userId && hasRequiredKaratProfile(prev.profile)
              ? prev
              : { userId, profile: summary.profile, loaded: true }
          );
          return summary.profile;
        }
        return null;
      } catch {
        if (!signal.aborted) {
          setProfileState((prev) =>
            prev?.userId === userId ? prev : { userId, profile: null, loaded: true }
          );
        }
        return null;
      } finally {
        if (summaryTaskRef.current === task) {
          summaryTaskRef.current = null;
        }
      }
    })();
    summaryTaskRef.current = task;
    return () => {
      controller.abort();
      if (summaryTaskRef.current === task) {
        summaryTaskRef.current = null;
      }
    };
  }, [customFetch, user?.id]);

  // Selected Exam Settings
  const [domain, setDomain] = useState<KaratDomain>("backend");
  const [interviewLanguage, setInterviewLanguage] =
    useState<KaratInterviewLanguage>("zh");
  const [level, setLevel] = useState<KaratLevel>("mid");
  const [mode, setMode] = useState<KaratMode>("practice");
  const [codingStyle, setCodingStyle] =
    useState<KaratCodingStylePreference>("random");
  const [accent, setAccent] = useState<KaratAccent>("us");
  const [speechRate, setSpeechRate] = useState<KaratSpeechRate>("normal");
  const [language, setLanguage] = useState<KaratLanguage>("python");
  const [questionSetId, setQuestionSetId] = useState<number | "">("");
  const [interviewerModel, setInterviewerModel] = useState<string>("");
  const [evaluatorModel, setEvaluatorModel] = useState<string>("");
  const [focusTopic, setFocusTopic] = useState<string>("");

  const generation = useRef<AbortController | null>(null);
  const latestSelection = useRef({ domain, level, language, questionSetId });
  useEffect(() => {
    latestSelection.current = { domain, level, language, questionSetId };
  }, [domain, level, language, questionSetId]);

  useEffect(() => () => generation.current?.abort(), []);

  // Mic Check Hook
  const micTester = useVoiceRecorder();

  const loadLobbyData = useCallback(async () => {
    setLoading(true);
    try {
      const [optRes, histRes] = await Promise.all([
        customFetch("/api/karat/options", { cache: "no-store" }, true),
        customFetch("/api/karat/history", {}, true),
      ]);
      const optData: KaratOptionsResponse | null = optRes.ok ? await optRes.json() : null;
      if (optData) {
        setOptions(optData);
        updateQuota(optData.daily_session_quota);
        const enabledKeys = new Set(
          (optData.models || []).filter((m) => !m.disabled).map((m) => m.key)
        );
        setInterviewerModel((cur) =>
          cur && enabledKeys.has(cur)
            ? cur
            : optData.defaults.interviewer_model_key
        );
        setEvaluatorModel((cur) =>
          cur && enabledKeys.has(cur)
            ? cur
            : optData.defaults.evaluator_model_key
        );
      }
      if (histRes.ok) {
        const histData: KaratHistoryItem[] = await histRes.json();
        setHistory(Array.isArray(histData) ? histData : []);
      }
    } catch {
      toast.error("加载 Karat 备考配置失败");
    } finally {
      setLoading(false);
    }
  }, [customFetch, updateQuota]);

  useEffect(() => {
    loadLobbyData();
  }, [loadLobbyData]);

  const currentDomainOption = useMemo(
    () => options?.domains.find((d) => d.key === domain),
    [options, domain]
  );

  const currentTemplateOption = options?.templates.find(
    (t) => t.key === BETA_TEMPLATE
  );

  const growthStats = useMemo(() => {
    const scored = history.filter(
      (h) => h.phase === "COMPLETED" && typeof h.overall_score === "number"
    );
    if (scored.length === 0) return null;
    const best = Math.max(...scored.map((s) => Number(s.overall_score ?? 0)));
    const latest = Number(scored[0].overall_score ?? 0);
    const prev = scored.length >= 2 ? Number(scored[1].overall_score ?? 0) : null;
    const delta = prev !== null ? Math.round((latest - prev) * 10) / 10 : null;
    return { count: scored.length, best, latest, delta };
  }, [history]);

  const filteredQuestionSets = useMemo(
    () => (options?.question_sets || []).filter(
      (q) => q.domain === domain && q.supported_languages.includes(language)
    ),
    [options, domain, language]
  );
  const selectedQuestionSet = filteredQuestionSets.find((q) => q.id === questionSetId);

  const handleDomainSelect = (nextDomain: KaratDomain) => {
    setDomain(nextDomain);
    setQuestionSetId("");
    const dom = options?.domains.find((d) => d.key === nextDomain);
    if (dom) {
      setLanguage(dom.default_language);
    }
  };

  const handleDeleteHistoryItem = async (item: KaratHistoryItem) => {
    if (deletingUid) return;
    const confirmed = window.confirm(
      `确定删除「${item.question_title}」这条模拟考记录吗？\n\n删除后「自动匹配未刷套题」可再次抽中这套题。删除记录不会返还开考次数。`
    );
    if (!confirmed) return;

    setDeletingUid(item.session_uid);
    try {
      const res = await customFetch(
        `/api/karat/sessions/${item.session_uid}`,
        { method: "DELETE" },
        true
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "删除模拟考记录失败");
        return;
      }
      setHistory((prev) =>
        prev.filter((h) => h.session_uid !== item.session_uid)
      );
      toast.success("已删除模拟考记录");
    } catch {
      toast.error("删除请求异常");
    } finally {
      setDeletingUid(null);
    }
  };

  const handleCreateAndEnter = async (redoFromUid?: string) => {
    if (creating || loading || exhausted || banned || checkingProfile) return;
    micTester.cancelRecording();

    const examPayload: KaratCreateSessionRequest = {
      domain,
      level,
      template_type: BETA_TEMPLATE,
      interview_language: interviewLanguage,
      mode,
      coding_style: codingStyle,
      accent,
      speech_rate: speechRate,
      language,
      interviewer_model_key: interviewerModel || undefined,
      evaluator_model_key: evaluatorModel || undefined,
      question_set_id: redoFromUid ? undefined : selectedQuestionSet?.id,
      redo_from_session_uid: redoFromUid,
    };

    if (hasRequiredKaratProfile(profile)) {
      createSession(examPayload);
      return;
    }

    let currentProfile = profile;
    if (!profileLoaded && user?.id) {
      const pendingTask =
        summaryTaskRef.current?.userId === user.id
          ? summaryTaskRef.current.promise
          : null;
      if (pendingTask) {
        setCheckingProfile(true);
        try {
          currentProfile = await Promise.race([
            pendingTask,
            new Promise<null>((resolve) =>
              window.setTimeout(() => resolve(null), 2500)
            ),
          ]);
        } finally {
          setCheckingProfile(false);
        }
      }
    }

    if (hasRequiredKaratProfile(currentProfile)) {
      createSession(examPayload);
      return;
    }

    setPendingExamPayload(examPayload);
    setProfileModalOpen(true);
  };

  const handleGenerateFreshQuestionSet = async () => {
    if (generation.current || banned) return;
    const controller = new AbortController();
    generation.current = controller;
    const { signal } = controller;
    const selection = latestSelection.current;
    setGeneratingSet(true);
    let phase: "starting" | "polling" | "refreshing" = "starting";
    try {
      const res = await customFetch(
        "/api/karat/question-sets/generate",
        {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain,
            level,
            language,
            focus_topic: focusTopic.trim() || undefined,
            model_key: evaluatorModel || undefined,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok || !data.task_id) {
        toast.error(data.error || "启动 AI 出题失败");
        return;
      }
      phase = "polling";
      const taskPath = `/api/karat/task/${encodeURIComponent(data.task_id)}`;
      const deadline = Date.now() + GENERATION_TIMEOUT_MS;
      let failures = 0;
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (signal.aborted) return;
        // A transient polling failure must never re-submit the generation request.
        const poll = await customFetch(
          taskPath, { signal, cache: "no-store" }, true
        ).catch(() => null);
        if (!poll || poll.status >= 500 || poll.status === 429) {
          if (signal.aborted) return;
          if (++failures < 3) continue;
          throw new Error("Question generation status unavailable");
        }
        failures = 0;
        const pollData = await poll.json();
        if (!poll.ok || pollData.status === "FAILED") {
          toast.error(pollData.error || "AI 出题失败，请稍后重试");
          return;
        }
        if (pollData.status === "PENDING" || pollData.status === "PROCESSING") continue;
        if (pollData.status !== "COMPLETED") throw new Error("Unknown generation status");

        phase = "refreshing";
        const response = await customFetch(
          "/api/karat/options", { signal, cache: "no-store" }, true
        );
        if (!response.ok) throw new Error("Failed to refresh question sets");
        const refreshed: KaratOptionsResponse = await response.json();
        const generated = refreshed.question_sets.find(
          (q) => q.id === pollData.result?.question_set_id
        );
        if (signal.aborted) return;
        setOptions(refreshed);
        updateQuota(refreshed.daily_session_quota);
        if (!generated) {
          toast("新题已生成，请稍后刷新题库查看");
          return;
        }
        // Keep any changes the user made while generation and validation ran.
        if (
          selection !== latestSelection.current ||
          generated.domain !== domain ||
          generated.level !== level ||
          !generated.supported_languages.includes(language)
        ) {
          toast.success("新题已入库，已保留当前考试配置");
          return;
        }
        setFocusTopic((current) => current === focusTopic ? "" : current);
        setQuestionSetId(generated.id);
        toast.success(`新题通过校验，已选中「${generated.title_zh || generated.title}」`);
        return;
      }
      toast("出题仍在后台进行，请稍后刷新题库查看");
    } catch {
      if (signal.aborted) return;
      if (phase === "refreshing") toast("新题已入库，请刷新页面查看");
      else if (phase === "polling") toast.error("暂时无法查询出题进度，请稍后刷新题库查看");
      else toast.error("启动 AI 出题失败，请检查网络后重试");
    } finally {
      generation.current = null;
      if (!signal.aborted) setGeneratingSet(false);
    }
  };

  const renderTrackIcon = (key: KaratDomain) => {
    if (key === "backend")
      return <Server className="w-4 h-4 text-indigo-500 shrink-0" />;
    if (key === "frontend")
      return <Layers className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (key === "data")
      return <Database className="w-4 h-4 text-sky-500 shrink-0" />;
    if (key === "devops")
      return <Terminal className="w-4 h-4 text-amber-500 shrink-0" />;
    if (key === "qa")
      return <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0" />;
    return <BrainCircuit className="w-4 h-4 text-violet-500 shrink-0" />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Compact Top Navigation Bar (56px) */}
      <header className="h-14 shrink-0 backdrop-blur-md bg-white/90 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800 z-30">
        <div className="w-full max-w-[1680px] mx-auto px-2 sm:px-5 xl:px-8 h-full flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-1 sm:gap-3 min-w-0">
            <KaratTooltip content="返回首页" placement="bottom" delayMs={80}>
              <Link
                href="/"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
                aria-label="返回首页"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </KaratTooltip>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="hidden sm:block p-1.5 rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <h1 className="text-base font-bold tracking-tight shrink-0">
                Karat<span className="hidden sm:inline"> AI 模拟面试</span>
              </h1>
              <InfoTooltip
                placement="bottom"
                title="Karat 模拟面试工作台"
                content="全流程复刻真实 Karat 技术面试：中/英双语语音面试官、Docker 隔离沙箱编码与 SQL 实战（内测期间每场 1 道代码题），考后按 Karat 官方四档标准评级并提供深度复盘与 AI 一对一私教辅导。"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            {user && (
              <LobbyProfileButton
                profile={profile}
                profileLoaded={profileLoaded}
                onOpen={() => {
                  setPendingExamPayload(null);
                  setProfileModalOpen(true);
                }}
              />
            )}
            {options?.sandbox_health && (
              <KaratTooltip
                placement="bottom"
                title={
                  options.sandbox_health.ok
                    ? "代码执行沙箱运行正常"
                    : "代码沙箱未连接"
                }
                content={
                  options.sandbox_health.ok
                    ? "支持在隔离容器内实时运行样例与隐藏测试用例。"
                    : options.sandbox_health.error || "请检查沙箱容器服务状态"
                }
                meta={
                  options.sandbox_health.ok
                    ? `已就绪环境：${options.sandbox_health.installed_runtimes.join(" · ")}`
                    : undefined
                }
              >
                <div
                  aria-label={options.sandbox_health.ok ? "代码沙箱在线" : "沙箱未启动"}
                  className={`flex items-center gap-1.5 p-1 sm:px-3 rounded-full text-sm font-medium border cursor-default ${
                    options.sandbox_health.ok
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      options.sandbox_health.ok
                        ? "bg-emerald-500"
                        : "bg-amber-500"
                    }`}
                  />
                  <span className="hidden md:inline">
                    {options.sandbox_health.ok ? "代码沙箱在线" : "沙箱未启动"}
                  </span>
                </div>
              </KaratTooltip>
            )}
            <ThemeToggle />
            <UserHeaderActions />
          </div>
        </div>
      </header>

      {/* Main Desktop Cockpit: Top-aligned, equal bottom silhouette */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-5 xl:px-8 py-4">
        {loading ? (
          <div className="py-24 flex items-center justify-center gap-3 text-slate-500 text-base">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>正在加载 Karat 题库与模拟考配置...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
            {/* LEFT (8 cols): Clean Minimalist Bento Cards + Equal-Width Launch Card */}
            <div className="lg:col-span-8 flex flex-col gap-3.5">
              <KaratSessionQuotaNotice {...quotaNotice} />
              {/* CARD 1: 6 Engineering Tracks (Single-Row Crisp Cards + Hover Tooltips) */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 xl:px-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      1. 岗位方向
                    </h2>
                    <InfoTooltip
                      title="6 大 Karat 工程方向（Role Archetype）"
                      content="按 Karat 官方岗位模型划分，悬停任意方向卡片可查看考察重点与支持语言，点击即可切换对应双语题库与默认编程语言。"
                    />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-sm text-slate-600 dark:text-slate-300 font-medium">
                    {options ? `${options.question_sets.length} 套双语题库` : "双语题库"}
                  </span>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {(options?.domains || []).map((d) => {
                    const active = domain === d.key;
                    return (
                      <KaratTooltip
                        key={d.key}
                        title={d.label}
                        content={d.subtitle}
                        meta={`支持语言：${d.languages.map((l) => l.toUpperCase()).join(" / ")}`}
                        delayMs={150}
                        className="flex"
                      >
                        <button
                          onClick={() => handleDomainSelect(d.key)}
                          className={`w-full text-left px-3.5 py-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                            active
                              ? "border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 ring-1 ring-indigo-500 shadow-sm"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-indigo-400/60 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-sm min-w-0">
                            {renderTrackIcon(d.key)}
                            <span className="truncate">{d.label}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-sm font-mono uppercase shrink-0 ${
                              active
                                ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold"
                                : "bg-slate-200/60 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {d.default_language}
                          </span>
                        </button>
                      </KaratTooltip>
                    );
                  })}
                </div>
              </section>

              {/* CARD 2: Interview Language + Immersion Mode Side-by-Side */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-sm space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      2. 模拟考语言
                    </h2>
                    <InfoTooltip
                      title="语言平滑进阶"
                      content="初次接触 Karat 建议先选全中文快速走通流程与编码节奏，熟练后再切换全英文对标真实海外考场。"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <KaratTooltip
                      title="全中文模拟（新手推荐）"
                      content="全程中文语音问答与中文题干，帮你零门槛熟悉 Karat 流程与编码节奏；考后复盘自动附赠英文高分对照表达。"
                      delayMs={140}
                      className="flex"
                    >
                      <button
                        onClick={() => setInterviewLanguage("zh")}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                          interviewLanguage === "zh"
                            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-1 ring-emerald-500"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-emerald-400/50"
                        }`}
                      >
                        <span className="font-semibold text-sm truncate">
                          全中文模拟
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm font-medium shrink-0">
                          推荐
                        </span>
                      </button>
                    </KaratTooltip>

                    <KaratTooltip
                      title="全英文模拟（真实实战）"
                      content="全英文口语问答与英文长题干，1:1 对标海外真实 Karat 考场，同步评估英文表达流畅度与审题准确度。"
                      delayMs={140}
                      className="flex"
                    >
                      <button
                        onClick={() => setInterviewLanguage("en")}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                          interviewLanguage === "en"
                            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-indigo-400/50"
                        }`}
                      >
                        <span className="font-semibold text-sm truncate">
                          全英文模拟
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-sm font-medium shrink-0">
                          实战
                        </span>
                      </button>
                    </KaratTooltip>
                  </div>
                </section>

                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-sm space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      3. 沉浸梯度
                    </h2>
                    <InfoTooltip
                      title="字幕与辅助开关"
                      content="控制考场内是否显示面试官实时语音字幕与技术术语速查，按当前备考阶段自由切换。"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <KaratTooltip
                      title="备考训练（带字幕）"
                      content="开启面试官实时对话字幕与术语速查，适合前期打磨审题理解、口语回答结构与解题节奏。"
                      delayMs={140}
                      className="flex"
                    >
                      <button
                        onClick={() => setMode("practice")}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                          mode === "practice"
                            ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-sky-400/50"
                        }`}
                      >
                        <span className="font-semibold text-sm truncate">
                          备考训练
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-300 text-sm font-medium shrink-0">
                          带字幕
                        </span>
                      </button>
                    </KaratTooltip>

                    <KaratTooltip
                      title="全真模拟（无字幕）"
                      content="隐藏实时字幕与术语提示，纯听力高压还原真实 Karat 远程语音面试环境。"
                      delayMs={140}
                      className="flex"
                    >
                      <button
                        onClick={() => setMode("exam")}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                          mode === "exam"
                            ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 ring-1 ring-rose-500"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-rose-400/50"
                        }`}
                      >
                        <span className="font-semibold text-sm truncate">
                          全真模拟
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-300 text-sm font-medium shrink-0">
                          无字幕
                        </span>
                      </button>
                    </KaratTooltip>
                  </div>
                </section>
              </div>

              {/* CARD 3: Exam Parameters & Question Set (Balanced 2 rows x 3 cols) */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 xl:px-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      4. 考场参数
                    </h2>
                    <InfoTooltip
                      title="考场参数与交叉随机组合"
                      content="内置套题支持从 Part 1、2、3 中抽题，搭配从零实现或排错改造，并从同方向题库抽取技术问答。重复选择同一套题时，系统会优先分配未练过的组合。"
                    />
                  </div>

                  {/* Compact Inline Dual Coding Style Selector (Zero extra vertical height) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      代码题型
                    </span>
                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800/90 p-0.5 border border-slate-200 dark:border-slate-700 text-sm">
                      <KaratTooltip
                        title="随机抽签（默认 · 对标真实 Karat 盲抽）"
                        content="开考时按 50% / 50% 随机抽取「从零递进实现」或「已有代码排错与改造」，最贴近真实 Karat 考场的不确定性。"
                        delayMs={140}
                      >
                        <button
                          type="button"
                          onClick={() => setCodingStyle("random")}
                          className={`px-3 py-1 rounded-lg font-semibold transition ${
                            codingStyle === "random"
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          随机抽签
                        </button>
                      </KaratTooltip>
                      <KaratTooltip
                        title="从零递进实现（Greenfield）"
                        content="从空白函数模板开始，独立完成本场工程编程题。"
                        delayMs={140}
                      >
                        <button
                          type="button"
                          onClick={() => setCodingStyle("greenfield")}
                          className={`px-3 py-1 rounded-lg font-semibold transition ${
                            codingStyle === "greenfield"
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          从零实现
                        </button>
                      </KaratTooltip>
                      <KaratTooltip
                        title="已有代码排错与改造（Debug & Modify）"
                        content="编辑器预置前任同事编写的含缺陷初版代码，考察快速读懂陌生代码、跑单测定位根因 Bug 与增量改造能力。"
                        delayMs={140}
                      >
                        <button
                          type="button"
                          onClick={() => setCodingStyle("debug_modify")}
                          className={`px-3 py-1 rounded-lg font-semibold transition ${
                            codingStyle === "debug_modify"
                              ? "bg-amber-600 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          排错与改造
                        </button>
                      </KaratTooltip>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-sm text-slate-600 dark:text-slate-300 font-medium block">
                      目标职级
                    </span>
                    <select
                      value={level}
                      onChange={(e) => setLevel(e.target.value as KaratLevel)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {(options?.levels || []).map((lv) => (
                        <option key={lv.key} value={lv.key}>
                          {lv.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1">
                      <span className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                        代码题数量
                      </span>
                      {currentTemplateOption && (
                        <InfoTooltip
                          title={currentTemplateOption.label}
                          content={currentTemplateOption.description}
                        />
                      )}
                    </div>
                    <select
                      aria-label="代码题数量"
                      defaultValue={BETA_TEMPLATE}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {(options?.templates || []).map((t) => (
                        <option key={t.key} value={t.key} disabled={t.key !== BETA_TEMPLATE}>
                          {t.key === BETA_TEMPLATE ? t.label : `${t.label} · 内测暂未开放`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-sm text-slate-600 dark:text-slate-300 font-medium block">
                      编程语言
                    </span>
                    <select
                      aria-label="编程语言"
                      value={language}
                      onChange={(e) => {
                        const next = e.target.value as KaratLanguage;
                        if (selectedQuestionSet && !selectedQuestionSet.supported_languages.includes(next)) {
                          setQuestionSetId("");
                          toast("原套题不支持该语言，已切换为自动匹配");
                        }
                        setLanguage(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {(
                        currentDomainOption?.languages || [
                          "python",
                          "javascript",
                        ]
                      ).map((lang) => (
                        <option key={lang} value={lang}>
                          {lang.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-sm text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      {interviewLanguage === "zh" ? "面试官音色" : "面试官口音"}
                    </span>
                    <select
                      value={accent}
                      onChange={(e) => setAccent(e.target.value as KaratAccent)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {interviewLanguage === "zh" ? (
                        <>
                          <option value="us">标准男声（Alloy）</option>
                          <option value="uk">沉稳男声（Echo）</option>
                          <option value="in">低沉专业（Onyx）</option>
                          <option value="au">清晰女声（Nova）</option>
                        </>
                      ) : (
                        (options?.accents || []).map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.label}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-sm text-slate-600 dark:text-slate-300 font-medium block">
                      语音语速
                    </span>
                    <select
                      value={speechRate}
                      onChange={(e) =>
                        setSpeechRate(e.target.value as KaratSpeechRate)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {(options?.speech_rates || []).map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                        套题选择
                      </span>
                      <span className="text-sm text-indigo-600 dark:text-indigo-400 font-medium">
                        {filteredQuestionSets.length} 套可选
                      </span>
                    </div>
                    <select
                      aria-label="套题选择"
                      value={selectedQuestionSet?.id ?? ""}
                      onChange={(e) =>
                        setQuestionSetId(
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">自动匹配未刷套题（推荐）</option>
                      {filteredQuestionSets.map((q) => (
                        <option key={q.id} value={q.id}>
                          [{q.level.toUpperCase()}]{" "}
                          {interviewLanguage === "zh" && q.title_zh
                            ? q.title_zh
                            : q.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* CARD 4: Custom AI Question Generator & Model Channels */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 xl:px-5 shadow-sm space-y-2.5">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-violet-500 shrink-0" />
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    5. AI 定制新题 & 模型
                  </h2>
                  <InfoTooltip
                    title="AI 定制出题与沙箱自检"
                    content="每套包含至少 3 道技术问答和 3 道编程题，每道编程题均有从零实现和排错改造两个版本。套题通过沙箱校验后入库，内测期间每场抽取 1 道编程题。"
                  />
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
                  <div className="xl:col-span-6 flex items-center gap-2">
                    <input
                      type="text"
                      value={focusTopic}
                      onChange={(e) => setFocusTopic(e.target.value)}
                      placeholder="输入考点主题（可选），如 Distributed Cache / SQL Funnel"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    <KaratTooltip
                      title="生成并沙箱自检新题"
                      content={`按当前岗位方向、职级和 ${language.toUpperCase()} 生成新题。生成和校验可能需要几分钟。`}
                      delayMs={180}
                    >
                      <button
                        onClick={handleGenerateFreshQuestionSet}
                        disabled={generatingSet || banned}
                        aria-busy={generatingSet}
                        className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 transition"
                      >
                        {generatingSet ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Wand2 className="w-4 h-4" />
                        )}
                        {generatingSet ? "生成并校验中…" : "AI 生成新题"}
                      </button>
                    </KaratTooltip>
                  </div>

                  <div className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1 shrink-0">
                        <Cpu className="w-4 h-4 text-indigo-500" />
                        面试官
                      </span>
                      <InfoTooltip
                        title="实时面试官模型"
                        content="负责考场内实时语音问答与编码启发引导，推荐使用低延迟模型以保证流畅对话。"
                      />
                      <select
                        value={interviewerModel}
                        onChange={(e) => setInterviewerModel(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
                      >
                        {(options?.models || []).map((m) => (
                          <option
                            key={m.key}
                            value={m.key}
                            disabled={Boolean(m.disabled)}
                          >
                            {m.disabled ? `${m.name}（内测暂未开放）` : m.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-sm text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1 shrink-0">
                        <Award className="w-4 h-4 text-violet-500" />
                        评级/私教
                      </span>
                      <InfoTooltip
                        title="评级与复盘私教模型"
                        content="负责考后 Karat 四档评级、隐藏用例与代码质量剖析、深度复盘报告以及一对一私教辅导，推荐使用强推理模型。"
                      />
                      <select
                        value={evaluatorModel}
                        onChange={(e) => setEvaluatorModel(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
                      >
                        {(options?.models || []).map((m) => (
                          <option
                            key={m.key}
                            value={m.key}
                            disabled={Boolean(m.disabled)}
                          >
                            {m.disabled ? `${m.name}（内测暂未开放）` : m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </section>

              {/* CARD 5: Equal-Width Pre-Exam Mic Check, Summary & Launch CTA */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-500/30 dark:border-indigo-500/30 px-4 py-3.5 xl:px-5 shadow-sm space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 text-emerald-500 shrink-0" />
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      6. 启动考场
                    </h2>
                    <InfoTooltip
                      title="考前设备与语音说明"
                      content="开考前建议点击「测麦克风」确认拾音正常；进入考场后默认开启「自动静音停」收音，平时闭麦不录键盘声，按 Alt+M 或点击说话按钮即可自然交流。"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold">
                      {currentDomainOption?.label || domain}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono uppercase">
                      {level} · {language}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                      {interviewLanguage === "zh" ? "全中文" : "全英文"} ·{" "}
                      {mode === "practice" ? "带字幕" : "无字幕"} ·{" "}
                      {codingStyle === "random"
                        ? "随机抽签"
                        : codingStyle === "debug_modify"
                          ? "排错与改造"
                          : "从零实现"}
                    </span>
                    {currentTemplateOption && (
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-semibold">
                        {currentTemplateOption.max_coding_parts} 道代码题 ·{" "}
                        {Math.round(currentTemplateOption.duration_seconds / 60)}{" "}
                        分钟
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* Left: Compact Mic Check + Equalizer */}
                  <div className="flex items-center gap-3">
                    <KaratTooltip
                      title={
                        micTester.isRecording ? "正在检测麦克风" : "考前拾音自检"
                      }
                      content={
                        micTester.isRecording
                          ? "对着麦克风正常说话，右侧绿色音量条跳动即表示拾音正常，点击可结束检测。"
                          : "开考前建议测试一次麦克风权限与拾音状态，避免进入考场后无声音。"
                      }
                      delayMs={140}
                    >
                      <button
                        onClick={() =>
                          micTester.isRecording
                            ? micTester.cancelRecording()
                            : micTester.startRecording()
                        }
                        className={`px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2 transition ${
                          micTester.isRecording
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Mic
                          className={`w-4 h-4 ${
                            micTester.isRecording
                              ? "text-emerald-500 animate-pulse"
                              : ""
                          }`}
                        />
                        {micTester.isRecording ? "停止检测" : "测麦克风"}
                      </button>
                    </KaratTooltip>
                    <LobbyMicBars
                      level={micTester.micLevel}
                      active={micTester.isRecording}
                    />
                    {micTester.micError && (
                      <span className="text-sm text-rose-500 max-w-xs truncate">
                        {micTester.micError}
                      </span>
                    )}
                    {!micTester.micError && micTester.isRecording && (
                      <span className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                        拾音检测中…
                      </span>
                    )}
                    <KaratTooltip
                      title="模拟考含金量统计说明"
                      content="为客观评估练习成绩的真实含金量，系统会在考场内无感记录切屏离开时长、外部粘贴与内置 AI 辅助使用情况，仅用于复盘与后台审计参考，绝不强制中断考试。"
                      delayMs={140}
                    >
                      <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 cursor-help">
                        <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
                        专注度参考已开启
                      </span>
                    </KaratTooltip>
                  </div>

                  {/* Right: Primary Start Exam CTA */}
                  <button
                    onClick={() => void handleCreateAndEnter()}
                    disabled={creating || checkingProfile || loading || exhausted || banned}
                    className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/25 transition shrink-0 ml-auto"
                  >
                    {creating || checkingProfile ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    {banned
                      ? "已暂停创建新考试"
                      : exhausted
                        ? "今日开考次数已用完"
                        : interviewLanguage === "zh"
                          ? "开始全中文模拟"
                          : "开始全英文模拟"}
                  </button>
                </div>
              </section>
            </div>

            {/* RIGHT (4 cols): Matches Left Column Top & Bottom Edges Exactly on Desktop */}
            <aside className="lg:col-span-4 relative min-h-[540px] lg:min-h-0">
              <div className="lg:absolute lg:inset-0 flex flex-col gap-3.5">
                {/* Top Card: History & Growth Stats (takes remaining height, scrolls internally) */}
                <div className="flex-1 min-h-[240px] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <History className="w-4 h-4 text-indigo-500" />
                      模拟考记录
                    </h2>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      共 {history.length} 场
                    </span>
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col p-4 gap-3">
                    {/* Growth Summary Strip */}
                    {growthStats && (
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-2.5 text-center shrink-0">
                        <div>
                          <div className="text-sm text-slate-500">已完成</div>
                          <div className="text-base font-extrabold text-slate-900 dark:text-white">
                            {growthStats.count} 场
                          </div>
                        </div>
                        <div>
                          <div className="text-sm text-slate-500">最高分</div>
                          <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                            {growthStats.best}
                          </div>
                        </div>
                        <div>
                          <div className="text-sm text-slate-500">较上场</div>
                          <div
                            className={`text-base font-extrabold ${
                              growthStats.delta === null
                                ? "text-slate-400"
                                : growthStats.delta >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-500"
                            }`}
                          >
                            {growthStats.delta === null
                              ? "首场"
                              : `${growthStats.delta >= 0 ? "+" : ""}${growthStats.delta}`}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Scrollable History List */}
                    {history.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 space-y-2 text-slate-400">
                        <ShieldCheck className="w-9 h-9 opacity-45" />
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                          暂无模拟考记录
                        </p>
                        <p className="text-sm text-slate-400">
                          完成左侧配置后即可开考
                        </p>
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
                        {history.map((item) => {
                          const isDone = item.phase === "COMPLETED";
                          const isActive =
                            item.phase !== "COMPLETED" &&
                            item.phase !== "ABANDONED" &&
                            item.phase !== "EVALUATING";
                          return (
                            <div
                              key={item.session_uid}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 hover:border-indigo-400/50 transition"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm truncate">
                                    {item.question_title}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-sm text-slate-500">
                                    <span className="uppercase font-medium text-indigo-600 dark:text-indigo-400">
                                      {item.domain}
                                    </span>
                                    <span>·</span>
                                    <span className="uppercase">
                                      {item.level}
                                    </span>
                                    <span>·</span>
                                    <span>{item.language.toUpperCase()}</span>
                                    <span
                                      className={`px-1.5 rounded font-medium ${
                                        item.interview_language === "zh"
                                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                          : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                                      }`}
                                    >
                                      {item.interview_language === "zh"
                                        ? "中文"
                                        : "EN"}
                                    </span>
                                    {item.coding_style === "debug_modify" && (
                                      <span className="px-1.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
                                        排错改造
                                      </span>
                                    )}
                                    {item.parent_session_uid && (
                                      <span className="px-1.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">
                                        Redo
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {item.karat_recommendation ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-sm font-semibold border shrink-0 ${recommendationBadgeStyle(
                                      item.karat_recommendation
                                    )}`}
                                  >
                                    {item.karat_recommendation}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-sm bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0">
                                    {item.phase}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-sm">
                                <div className="flex items-center gap-3 text-slate-500">
                                  {item.overall_score != null && (
                                    <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                                      <Award className="w-3.5 h-3.5 text-amber-500" />
                                      {item.overall_score} 分
                                    </span>
                                  )}
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    Hint ×{item.hint_count}
                                  </span>
                                  {(item.ai_assist_count ?? 0) > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-medium">
                                      <Sparkles className="w-3.5 h-3.5" />
                                      AI辅助 ×{item.ai_assist_count}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {isActive && (
                                    <Link
                                      href={`/karat/session/${item.session_uid}`}
                                      className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                                    >
                                      继续考试
                                    </Link>
                                  )}
                                  {isDone && (
                                    <>
                                      <Link
                                        href={`/karat/report/${item.session_uid}`}
                                        className="px-2.5 py-1 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-semibold"
                                      >
                                        深度复盘
                                      </Link>
                                      <button
                                        onClick={() =>
                                          void handleCreateAndEnter(item.session_uid)
                                        }
                                        disabled={creating || checkingProfile || exhausted || banned}
                                        title={
                                          banned
                                            ? "当前账号已暂停创建新考试"
                                            : exhausted
                                              ? "今日开考次数已用完"
                                              : "重考会用掉一次开考机会"
                                        }
                                        className="px-2.5 py-1 rounded-md bg-violet-600/15 hover:bg-violet-600/25 text-violet-700 dark:text-violet-300 font-medium flex items-center gap-1 disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Redo
                                      </button>
                                    </>
                                  )}
                                  <KaratTooltip
                                    content="删除此条记录（删除后「自动匹配未刷套题」可再次抽中这套题）"
                                    placement="top"
                                    delayMs={100}
                                  >
                                    <button
                                      type="button"
                                      aria-label={`删除 ${item.question_title}`}
                                      disabled={deletingUid === item.session_uid}
                                      onClick={() => handleDeleteHistoryItem(item)}
                                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 transition"
                                    >
                                      {deletingUid === item.session_uid ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                      ) : (
                                        <Trash2 className="w-4 h-4" />
                                      )}
                                    </button>
                                  </KaratTooltip>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Card: Minimalist Live Pacing Bar + 4-Tier Karat Rubric with Tooltips */}
                <div className="shrink-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        Karat 评级 & 节奏
                      </h3>
                      <InfoTooltip
                        title="Karat 官方四档评估标准"
                        content="交卷后系统将结合隐藏用例通过率、代码规范与边界处理、技术问答深度与口语表达综合打分，悬停下方各档位可查看具体判定口径。"
                      />
                    </div>
                    {currentTemplateOption && (
                      <span className="text-sm font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                        {Math.round(currentTemplateOption.duration_seconds / 60)}{" "}
                        min
                      </span>
                    )}
                  </div>

                  {/* Live Template Pacing Bar */}
                  {currentTemplateOption && (
                    <div className="space-y-1.5">
                      <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 gap-0.5">
                        {currentTemplateOption.has_discussion && (
                          <KaratTooltip
                            title="口语技术场景问答"
                            content={`约 ${currentTemplateOption.discussion_minutes} 分钟，围绕所选方向进行架构设计、原理剖析与工程排障追问。`}
                            delayMs={100}
                            className="h-full"
                            style={{
                              width: `${Math.round(
                                (currentTemplateOption.discussion_minutes /
                                  Math.max(
                                    1,
                                    Math.round(
                                      currentTemplateOption.duration_seconds / 60
                                    )
                                  )) *
                                  100
                              )}%`,
                            }}
                          >
                            <div className="w-full h-full bg-violet-500 cursor-help" />
                          </KaratTooltip>
                        )}
                        <KaratTooltip
                          title={
                            currentTemplateOption.max_coding_parts === 1
                              ? "1 道交叉抽签实操编码"
                              : `Part 1–${currentTemplateOption.max_coding_parts} 交叉组合实操编码`
                          }
                          content={
                            currentTemplateOption.max_coding_parts === 1
                              ? `约 ${currentTemplateOption.coding_minutes} 分钟，从本套题 Part 1/2/3 × 双题型中优先抽未练过的 1 道核心工程编程题，跑通全部样例后即可直接交卷评估。`
                              : `约 ${currentTemplateOption.coding_minutes} 分钟，共 ${currentTemplateOption.max_coding_parts} 道递进编程题，通过样例测试后由面试官自动解锁下一题。`
                          }
                          delayMs={100}
                          className="h-full flex-1"
                        >
                          <div className="w-full h-full bg-emerald-500 cursor-help" />
                        </KaratTooltip>
                        <KaratTooltip
                          title="交卷评级与 AI 私教复盘"
                          content="自动运行全部隐藏用例，生成 Karat 四档报告、逐题改进话术与一对一私教对话。"
                          delayMs={100}
                          className="h-full w-[12%]"
                        >
                          <div className="w-full h-full bg-sky-500 cursor-help" />
                        </KaratTooltip>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500 dark:text-slate-400">
                        {currentTemplateOption.has_discussion ? (
                          <span>
                            问答 {currentTemplateOption.discussion_minutes}m
                          </span>
                        ) : (
                          <span>纯编程直入</span>
                        )}
                        <span>
                          编码 {currentTemplateOption.coding_minutes}m
                        </span>
                        <span>私教复盘</span>
                      </div>
                    </div>
                  )}

                  {/* Compact 2x2 Official Tier Grid (Hover for Detailed Rubric) */}
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <KaratTooltip
                      title="Fast Track（88–100 分）"
                      content="本场配置的编程题高分全通，边界与异常覆盖完整，技术问答深入清晰，可直接快速推进终面。"
                      delayMs={120}
                      className="flex"
                    >
                      <div className="w-full rounded-lg border border-emerald-500/25 bg-emerald-500/5 hover:bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 transition cursor-help">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 truncate">
                          Fast Track
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          88–100
                        </span>
                      </div>
                    </KaratTooltip>

                    <KaratTooltip
                      title="Invite to Next Round（72–87 分）"
                      content="核心编程题稳定通过，代码规范且问答有条理，符合进入下一轮面试的录用标准。"
                      delayMs={120}
                      className="flex"
                    >
                      <div className="w-full rounded-lg border border-sky-500/25 bg-sky-500/5 hover:bg-sky-500/10 px-3 py-2 flex items-center justify-between gap-2 transition cursor-help">
                        <span className="font-bold text-sky-700 dark:text-sky-300 truncate">
                          Invite Next
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          72–87
                        </span>
                      </div>
                    </KaratTooltip>

                    <KaratTooltip
                      title="Requires Further Review（55–71 分）"
                      content="部分核心用例未通过、边界处理遗漏或表达不够完整，建议结合复盘报告针对性练习后重考。"
                      delayMs={120}
                      className="flex"
                    >
                      <div className="w-full rounded-lg border border-amber-500/25 bg-amber-500/5 hover:bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 transition cursor-help">
                        <span className="font-bold text-amber-700 dark:text-amber-300 truncate">
                          Further Review
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          55–71
                        </span>
                      </div>
                    </KaratTooltip>

                    <KaratTooltip
                      title="Do Not Pursue（0–54 分）"
                      content="基础数据结构、审题理解或关键边界处理存在明显偏差，建议先在备考训练模式下系统夯实。"
                      delayMs={120}
                      className="flex"
                    >
                      <div className="w-full rounded-lg border border-rose-500/25 bg-rose-500/5 hover:bg-rose-500/10 px-3 py-2 flex items-center justify-between gap-2 transition cursor-help">
                        <span className="font-bold text-rose-700 dark:text-rose-300 truncate">
                          Do Not Pursue
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          0–54
                        </span>
                      </div>
                    </KaratTooltip>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
      {profileModalOpen && (
        <KaratCandidateProfileModal
          requireForExam={Boolean(pendingExamPayload)}
          onClose={() => {
            setProfileModalOpen(false);
            setPendingExamPayload(null);
          }}
          onSaved={(updated) => {
            setProfileState({
              userId: updated.user_id,
              profile: updated,
              loaded: true,
            });
            if (pendingExamPayload && hasRequiredKaratProfile(updated)) {
              const nextExam = pendingExamPayload;
              setPendingExamPayload(null);
              createSession(nextExam);
            }
          }}
        />
      )}
    </div>
  );
}
