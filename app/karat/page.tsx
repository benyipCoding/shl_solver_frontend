"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Wand2,
} from "lucide-react";

import UserHeaderActions from "@/components/common/UserHeaderActions";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { useFetch } from "@/context/FetchContext";
import { useVoiceRecorder } from "@/components/karat/hooks/useVoiceRecorder";
import {
  KaratAccent,
  KaratDomain,
  KaratHistoryItem,
  KaratInterviewLanguage,
  KaratLanguage,
  KaratLevel,
  KaratMode,
  KaratOptionsResponse,
  KaratSpeechRate,
  KaratTemplateType,
} from "@/interfaces/karat";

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
    <div
      className="flex items-end gap-1 h-5 px-1"
      title="麦克风实时音量"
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
  );
}

export default function KaratLobbyPage() {
  const router = useRouter();
  const { customFetch } = useFetch();

  const [options, setOptions] = useState<KaratOptionsResponse | null>(null);
  const [history, setHistory] = useState<KaratHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [generatingSet, setGeneratingSet] = useState(false);

  // Selected Exam Settings
  const [domain, setDomain] = useState<KaratDomain>("backend");
  const [interviewLanguage, setInterviewLanguage] =
    useState<KaratInterviewLanguage>("zh");
  const [level, setLevel] = useState<KaratLevel>("mid");
  const [templateType, setTemplateType] =
    useState<KaratTemplateType>("standard_60");
  const [mode, setMode] = useState<KaratMode>("practice");
  const [accent, setAccent] = useState<KaratAccent>("us");
  const [speechRate, setSpeechRate] = useState<KaratSpeechRate>("normal");
  const [language, setLanguage] = useState<KaratLanguage>("python");
  const [questionSetId, setQuestionSetId] = useState<number | "">("");
  const [interviewerModel, setInterviewerModel] = useState<string>("");
  const [evaluatorModel, setEvaluatorModel] = useState<string>("");
  const [focusTopic, setFocusTopic] = useState<string>("");

  // Mic Check Hook
  const micTester = useVoiceRecorder();

  const loadLobbyData = useCallback(async () => {
    setLoading(true);
    try {
      const [optRes, histRes] = await Promise.all([
        customFetch("/api/karat/options", {}, true),
        customFetch("/api/karat/history", {}, true),
      ]);
      if (optRes.ok) {
        const optData: KaratOptionsResponse = await optRes.json();
        setOptions(optData);
        setInterviewerModel(
          (cur) => cur || optData.defaults.interviewer_model_key
        );
        setEvaluatorModel((cur) => cur || optData.defaults.evaluator_model_key);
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
  }, [customFetch]);

  useEffect(() => {
    loadLobbyData();
  }, [loadLobbyData]);

  const currentDomainOption = useMemo(
    () => options?.domains.find((d) => d.key === domain),
    [options, domain]
  );

  const currentTemplateOption = useMemo(
    () => options?.templates.find((t) => t.key === templateType),
    [options, templateType]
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
    () => (options?.question_sets || []).filter((q) => q.domain === domain),
    [options, domain]
  );

  const handleDomainSelect = (nextDomain: KaratDomain) => {
    setDomain(nextDomain);
    setQuestionSetId("");
    const dom = options?.domains.find((d) => d.key === nextDomain);
    if (dom) {
      setLanguage(dom.default_language);
    }
  };

  const handleCreateAndEnter = async (redoFromUid?: string) => {
    setCreating(true);
    micTester.cancelRecording();
    try {
      const res = await customFetch(
        "/api/karat/sessions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain,
            level,
            template_type: templateType,
            interview_language: interviewLanguage,
            mode,
            accent,
            speech_rate: speechRate,
            language,
            interviewer_model_key: interviewerModel || undefined,
            evaluator_model_key: evaluatorModel || undefined,
            question_set_id:
              !redoFromUid && questionSetId !== ""
                ? Number(questionSetId)
                : undefined,
            redo_from_session_uid: redoFromUid || undefined,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "创建考场失败");
        return;
      }
      router.push(`/karat/session/${data.session_uid}`);
    } catch {
      toast.error("创建 Karat 考场异常");
    } finally {
      setCreating(false);
    }
  };

  const handleGenerateFreshQuestionSet = async () => {
    setGeneratingSet(true);
    try {
      const res = await customFetch(
        "/api/karat/question-sets/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain,
            level,
            focus_topic: focusTopic.trim() || undefined,
            model_key: evaluatorModel || undefined,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "启动 AI 出题失败");
        setGeneratingSet(false);
        return;
      }
      const taskId = data.task_id;
      toast("AI 正在生成套题并在沙箱中自检测试用例...", {
        icon: "✨",
      });
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const poll = await customFetch(`/api/karat/task/${taskId}`, {}, true);
        if (!poll.ok) continue;
        const pollData = await poll.json();
        if (pollData.status === "COMPLETED") {
          toast.success(
            `新题已通过沙箱校验入库：${pollData.result?.title || ""}`
          );
          setFocusTopic("");
          await loadLobbyData();
          if (pollData.result?.question_set_id) {
            setQuestionSetId(pollData.result.question_set_id);
          }
          setGeneratingSet(false);
          return;
        }
        if (pollData.status === "FAILED") {
          toast.error(`AI 出题未通过校验：${pollData.error || "请重试"}`);
          setGeneratingSet(false);
          return;
        }
      }
      toast.error("AI 出题超时，请稍后刷新查看");
    } catch {
      toast.error("AI 出题请求异常");
    } finally {
      setGeneratingSet(false);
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
        <div className="w-full max-w-[1680px] mx-auto px-5 xl:px-8 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
              title="返回首页"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <h1 className="text-base font-bold tracking-tight shrink-0">
                Karat AI 模拟面试工作台
              </h1>
              <span className="hidden xl:inline-block text-sm text-slate-400 dark:text-slate-500 truncate">
                · 中/英双语语音面试官 · 递进式编码与 SQL 沙箱 · Karat 四档评级与私教复盘
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {options?.sandbox_health && (
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium border ${
                  options.sandbox_health.ok
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                }`}
                title={
                  options.sandbox_health.ok
                    ? `Installed: ${options.sandbox_health.installed_runtimes.join(", ")}`
                    : options.sandbox_health.error
                }
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    options.sandbox_health.ok ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {options.sandbox_health.ok ? "代码沙箱在线" : "沙箱未启动"}
              </div>
            )}
            <ThemeToggle />
            <UserHeaderActions />
          </div>
        </div>
      </header>

      {/* Main Desktop Cockpit: Top-aligned, equal bottom silhouette */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-5 xl:px-8 py-3.5">
        {loading ? (
          <div className="py-24 flex items-center justify-center gap-3 text-slate-500 text-base">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>正在加载 Karat 题库与模拟考配置...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
            {/* LEFT (8 cols): Top-Aligned Tightly-Fitted Bento Cards + Equal-Width Launch Card */}
            <div className="lg:col-span-8 flex flex-col gap-3">
              {/* CARD 1: 6 Engineering Tracks (3 x 2 Grid) */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 xl:px-5 shadow-sm space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    1. 岗位方向 / Role Archetype（6 大 IT 工程领域）
                  </h2>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    内置 {options?.question_sets?.length ?? 14} 套双语真题 · 点击切换
                  </span>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {(options?.domains || []).map((d) => {
                    const active = domain === d.key;
                    return (
                      <button
                        key={d.key}
                        onClick={() => handleDomainSelect(d.key)}
                        className={`text-left px-3.5 py-2.5 rounded-xl border transition flex flex-col gap-1 ${
                          active
                            ? "border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 ring-1 ring-indigo-500 shadow-sm"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 hover:border-indigo-400/60 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold text-sm min-w-0">
                            {renderTrackIcon(d.key)}
                            <span className="truncate">{d.label}</span>
                          </div>
                          <span
                            className={`text-sm font-mono uppercase shrink-0 ${
                              active
                                ? "text-indigo-600 dark:text-indigo-300 font-semibold"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {d.default_language}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                          {d.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* CARD 2: Interview Language + Immersion Mode Side-by-Side */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-sm space-y-2">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    2. 模拟考语言（平滑进阶）
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => setInterviewLanguage("zh")}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition space-y-1 ${
                        interviewLanguage === "zh"
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-1 ring-emerald-500"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 hover:border-emerald-400/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold text-sm">
                        <span>全中文模拟</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-sm shrink-0">
                          新手推荐
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug">
                        中文语音与题干先熟流程，考后附赠英文对照
                      </p>
                    </button>

                    <button
                      onClick={() => setInterviewLanguage("en")}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition space-y-1 ${
                        interviewLanguage === "en"
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 hover:border-indigo-400/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold text-sm">
                        <span>全英文模拟</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-sm shrink-0">
                          真实实战
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug">
                        全英文口语问答与长题干，对标海外真考
                      </p>
                    </button>
                  </div>
                </section>

                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-sm space-y-2">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    3. 沉浸梯度（字幕与术语辅助）
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => setMode("practice")}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition space-y-1 ${
                        mode === "practice"
                          ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 hover:border-sky-400/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold text-sm">
                        <span>备考训练模式</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300 text-sm shrink-0">
                          带字幕
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug">
                        实时对话字幕 + 术语速查，练熟审题与节奏
                      </p>
                    </button>

                    <button
                      onClick={() => setMode("exam")}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition space-y-1 ${
                        mode === "exam"
                          ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 ring-1 ring-rose-500"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 hover:border-rose-400/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold text-sm">
                        <span>全真模拟模式</span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 text-sm shrink-0">
                          无字幕
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 leading-snug">
                        隐藏字幕与术语提示，纯听力高压还原考场
                      </p>
                    </button>
                  </div>
                </section>
              </div>

              {/* CARD 3: Exam Parameters & Question Set (Balanced 2 rows x 3 cols) */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 xl:px-5 shadow-sm space-y-2.5">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  4. 考场参数、面试官语音与套题选择
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 block">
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

                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 block">
                      考场时长模板
                    </span>
                    <select
                      value={templateType}
                      onChange={(e) =>
                        setTemplateType(e.target.value as KaratTemplateType)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {(options?.templates || []).map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 block">
                      编程语言
                    </span>
                    <select
                      value={language}
                      onChange={(e) =>
                        setLanguage(e.target.value as KaratLanguage)
                      }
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

                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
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

                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 block">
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

                  <div className="space-y-1">
                    <span className="text-sm text-slate-500 dark:text-slate-400 block">
                      套题选择（当前方向 {filteredQuestionSets.length} 套）
                    </span>
                    <select
                      value={questionSetId}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Wand2 className="w-4 h-4 text-violet-500" />
                    5. AI 定制新题 & 模型通道
                  </h2>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    生成新题后自动在 Docker 沙箱跑通参考解与测试用例
                  </span>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
                  <div className="xl:col-span-6 flex items-center gap-2">
                    <input
                      type="text"
                      value={focusTopic}
                      onChange={(e) => setFocusTopic(e.target.value)}
                      placeholder="可选考点主题，如：Distributed Cache / SQL Funnel / RAG"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    <button
                      onClick={handleGenerateFreshQuestionSet}
                      disabled={generatingSet}
                      className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 transition"
                    >
                      {generatingSet ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4" />
                      )}
                      AI 生成新题
                    </button>
                  </div>

                  <div className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                        <Cpu className="w-4 h-4 text-indigo-500" />
                        面试官
                      </span>
                      <select
                        value={interviewerModel}
                        onChange={(e) => setInterviewerModel(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
                      >
                        {(options?.models || []).map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                        <Award className="w-4 h-4 text-violet-500" />
                        评级/私教
                      </span>
                      <select
                        value={evaluatorModel}
                        onChange={(e) => setEvaluatorModel(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-sm"
                      >
                        {(options?.models || []).map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name}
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
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Mic className="w-4 h-4 text-emerald-500" />
                    6. 考前设备自检 & 启动考场
                  </h2>

                  <div className="flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold">
                      {currentDomainOption?.label || domain}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono uppercase">
                      {level} · {language}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                      {interviewLanguage === "zh" ? "全中文模拟" : "全英文模拟"} ·{" "}
                      {mode === "practice" ? "带字幕训练" : "无字幕全真"}
                    </span>
                    {currentTemplateOption && (
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-semibold">
                        {Math.round(currentTemplateOption.duration_seconds / 60)} 分钟
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* Left: Compact Mic Check + Equalizer */}
                  <div className="flex items-center gap-3">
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
                      {micTester.isRecording ? "停止麦克风检测" : "考前测麦克风"}
                    </button>
                    <LobbyMicBars
                      level={micTester.micLevel}
                      active={micTester.isRecording}
                    />
                    {micTester.micError ? (
                      <span className="text-sm text-rose-500 max-w-xs truncate">
                        {micTester.micError}
                      </span>
                    ) : (
                      <span className="hidden sm:inline text-sm text-slate-500 dark:text-slate-400">
                        {micTester.isRecording
                          ? "对着麦克风说话，音量条跳动即正常"
                          : "开考前建议测一下拾音"}
                      </span>
                    )}
                  </div>

                  {/* Right: Primary Start Exam CTA */}
                  <button
                    onClick={() => handleCreateAndEnter()}
                    disabled={creating || loading}
                    className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/25 transition shrink-0 ml-auto"
                  >
                    {creating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    {interviewLanguage === "zh"
                      ? "开始全中文 Karat 流程模拟"
                      : "开始全英文 Karat 模拟考试"}
                  </button>
                </div>
              </section>
            </div>

            {/* RIGHT (4 cols): Matches Left Column Top & Bottom Edges Exactly on Desktop */}
            <aside className="lg:col-span-4 relative min-h-[540px] lg:min-h-0">
              <div className="lg:absolute lg:inset-0 flex flex-col gap-3">
                {/* Top Card: History & Growth Stats (takes remaining height, scrolls internally) */}
              <div className="flex-1 min-h-[240px] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
                  <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-500" />
                    模拟考记录 & 成长曲线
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
                        还没有模拟考记录
                      </p>
                      <p className="text-sm leading-relaxed">
                        选好方向后点击右下角开考，考后自动生成深度复盘与 AI 私教辅导。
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
                                  <span className="uppercase">{item.level}</span>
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
                                        handleCreateAndEnter(item.session_uid)
                                      }
                                      className="px-2.5 py-1 rounded-md bg-violet-600/15 hover:bg-violet-600/25 text-violet-700 dark:text-violet-300 font-medium flex items-center gap-1"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      Redo
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Card: Always-Visible Live Pacing Bar + 4-Tier Karat Rubric */}
              <div className="shrink-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    Karat 四档评级 & 本场流程节奏
                  </h3>
                  {currentTemplateOption && (
                    <span className="text-sm font-mono text-indigo-600 dark:text-indigo-400">
                      共 {Math.round(currentTemplateOption.duration_seconds / 60)} min
                    </span>
                  )}
                </div>

                {/* Live Template Pacing Bar */}
                {currentTemplateOption && (
                  <div className="space-y-1.5">
                    <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 gap-0.5">
                      {currentTemplateOption.has_discussion && (
                        <div
                          className="bg-violet-500 h-full"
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
                          title="口语技术场景问答"
                        />
                      )}
                      <div className="bg-emerald-500 h-full flex-1" title="Part 1–3 递进编程" />
                      <div className="bg-sky-500 h-full w-[12%]" title="复杂度总结与复盘" />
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
                        编码 Part 1–3（{currentTemplateOption.coding_minutes}m）
                      </span>
                      <span>交卷 → 私教复盘</span>
                    </div>
                  </div>
                )}

                {/* Compact 2x2 Official Tier Grid */}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2">
                    <div className="font-bold text-emerald-700 dark:text-emerald-300">
                      Fast Track
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      88–100 · 三问近全通
                    </div>
                  </div>
                  <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 px-3 py-2">
                    <div className="font-bold text-sky-700 dark:text-sky-300">
                      Invite Next
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      72–87 · 前两问稳过
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2">
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                      Further Review
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      55–71 · 建议复盘重考
                    </div>
                  </div>
                  <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 px-3 py-2">
                    <div className="font-bold text-rose-700 dark:text-rose-300">
                      Do Not Pursue
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      0–54 · 基础或审题偏
                    </div>
                  </div>
                </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
