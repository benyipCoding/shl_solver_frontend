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
  Code2,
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
  const [templateType, setTemplateType] = useState<KaratTemplateType>("standard_60");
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
        setInterviewerModel((cur) => cur || optData.defaults.interviewer_model_key);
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
              !redoFromUid && questionSetId !== "" ? Number(questionSetId) : undefined,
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
      toast("AI 正在生成全英文 Karat 套题并在 Piston 沙箱自检测试用例...", {
        icon: "✨",
      });
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const poll = await customFetch(`/api/karat/task/${taskId}`, {}, true);
        if (!poll.ok) continue;
        const pollData = await poll.json();
        if (pollData.status === "COMPLETED") {
          toast.success(`新题已通过沙箱校验入库：${pollData.result?.title || ""}`);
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <nav className="sticky top-0 z-40 backdrop-blur-md bg-white/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-sm">
                <Headphones className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight">
                  Karat AI 模拟面试
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  中/英双语语音面试官 · 递进式在线编码 · Karat 四档评级
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {options?.sandbox_health && (
              <div
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm border ${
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
                <Terminal className="w-3.5 h-3.5" />
                {options.sandbox_health.ok ? "Piston 沙箱在线" : "Piston 沙箱未启动"}
              </div>
            )}
            <ThemeToggle />
            <UserHeaderActions />
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="py-24 flex items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>正在加载 Karat 题库与模拟考配置...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* LEFT 7 COLS: Exam Setup Card */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-indigo-500" />
                      配置你的 Karat 模拟面试
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      还原真实全英文 Interview Engineer 语音节奏、逐问解锁长题干与隐藏用例评级
                    </p>
                  </div>
                </div>

                {/* 1. Domain Selection */}
                <div className="space-y-2.5">
                  <label className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                    1. 选择岗位方向 / Role Archetype（6 大 IT 工程领域）
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(options?.domains || []).map((d) => {
                      const active = domain === d.key;
                      const renderTrackIcon = () => {
                        if (d.key === "backend") return <Server className="w-4 h-4 text-indigo-500 shrink-0" />;
                        if (d.key === "frontend") return <Layers className="w-4 h-4 text-emerald-500 shrink-0" />;
                        if (d.key === "data") return <Database className="w-4 h-4 text-sky-500 shrink-0" />;
                        if (d.key === "devops") return <Terminal className="w-4 h-4 text-amber-500 shrink-0" />;
                        if (d.key === "qa") return <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0" />;
                        return <BrainCircuit className="w-4 h-4 text-violet-500 shrink-0" />;
                      };
                      return (
                        <button
                          key={d.key}
                          onClick={() => handleDomainSelect(d.key)}
                          className={`text-left p-4 rounded-xl border transition ${
                            active
                              ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500"
                              : "border-slate-200 dark:border-slate-800 hover:border-indigo-400/50"
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-sm">
                            {renderTrackIcon()}
                            {d.label}
                          </div>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                            {d.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Interview Language: Chinese Onboarding vs Real English */}
                <div className="space-y-2.5">
                  <label className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                    2. 选择模拟考语言（平滑进阶路线）
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() => setInterviewLanguage("zh")}
                      className={`text-left p-4 rounded-xl border transition ${
                        interviewLanguage === "zh"
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-1 ring-emerald-500"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="font-semibold text-sm flex items-center justify-between">
                        <span>全中文模拟（流程熟悉）</span>
                        <span className="text-sm px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          新手推荐
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                        全中文语音对话 + 中文题干，先零语言负担跑通 60 分钟 Karat 节奏；考后自动附赠地道英文对照表达。
                      </p>
                    </button>

                    <button
                      onClick={() => setInterviewLanguage("en")}
                      className={`text-left p-4 rounded-xl border transition ${
                        interviewLanguage === "en"
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="font-semibold text-sm flex items-center justify-between">
                        <span>全英文模拟（真实 Karat）</span>
                        <span className="text-sm px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          实战标准
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                        全英文语音问答 + 原生长英文题干，完全还原海外 Karat 真实口语听力与英文审题压力。
                      </p>
                    </button>
                  </div>
                </div>

                {/* 3. Mode: Practice vs Exam */}
                <div className="space-y-2.5">
                  <label className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                    3. 沉浸梯度（字幕与术语提示控制）
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      onClick={() => setMode("practice")}
                      className={`text-left p-4 rounded-xl border transition ${
                        mode === "practice"
                          ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-500"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="font-semibold text-sm flex items-center justify-between">
                        <span>备考训练模式（Practice）</span>
                        <span className="text-sm px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                          带字幕辅助
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                        {interviewLanguage === "zh"
                          ? "实时中文字幕 + 关键术语解释，边听边看轻松掌握 Karat 问答、审题与复杂度节奏。"
                          : "全英文语音 + 实时英文字幕 + 英文术语英英释义，帮助建立全英文审题与 Think Aloud 习惯。"}
                      </p>
                    </button>

                    <button
                      onClick={() => setMode("exam")}
                      className={`text-left p-4 rounded-xl border transition ${
                        mode === "exam"
                          ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 ring-1 ring-rose-500"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="font-semibold text-sm flex items-center justify-between">
                        <span>全真模拟模式（Exam）</span>
                        <span className="text-sm px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300">
                          无字幕高压
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                        {interviewLanguage === "zh"
                          ? "隐藏实时字幕与术语提示，纯语音听面试官追问，还原真实考场临场压力。"
                          : "隐藏实时字幕与术语提示，纯英文听力 + 原生长题干限时作答，完全对标真实 Karat 考场。"}
                      </p>
                    </button>
                  </div>
                </div>

                {/* 3. Level, Template, Language */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-500">
                      目标职级
                    </label>
                    <select
                      value={level}
                      onChange={(e) => setLevel(e.target.value as KaratLevel)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    >
                      {(options?.levels || []).map((lv) => (
                        <option key={lv.key} value={lv.key}>
                          {lv.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-500">
                      考场时长模板
                    </label>
                    <select
                      value={templateType}
                      onChange={(e) =>
                        setTemplateType(e.target.value as KaratTemplateType)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    >
                      {(options?.templates || []).map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-500">
                      默认编程语言
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as KaratLanguage)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    >
                      {(currentDomainOption?.languages || ["python", "javascript"]).map(
                        (lang) => (
                          <option key={lang} value={lang}>
                            {lang.toUpperCase()}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                {/* 4. Accent, Speech Rate & Question Set */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-500 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />{" "}
                      {interviewLanguage === "zh" ? "面试官音色" : "面试官口音"}
                    </label>
                    <select
                      value={accent}
                      onChange={(e) => setAccent(e.target.value as KaratAccent)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    >
                      {interviewLanguage === "zh" ? (
                        <>
                          <option value="us">标准男声（Alloy）</option>
                          <option value="uk">沉稳男声（Echo）</option>
                          <option value="in">低沉专业男声（Onyx）</option>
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
                    <label className="text-sm font-medium text-slate-500">
                      语音语速
                    </label>
                    <select
                      value={speechRate}
                      onChange={(e) =>
                        setSpeechRate(e.target.value as KaratSpeechRate)
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    >
                      {(options?.speech_rates || []).map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-500">
                      套题选择
                    </label>
                    <select
                      value={questionSetId}
                      onChange={(e) =>
                        setQuestionSetId(
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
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

                {/* 5. Model Config (Aligned with SHL Models) */}
                <details className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-sm">
                  <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
                    高级模型与 AI 定制出题设置（沿用 SHL 模型通道）
                  </summary>
                  <div className="mt-3 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-slate-500">
                          实时面试官模型（默认 Gemini 4 Hydrogen）
                        </label>
                        <select
                          value={interviewerModel}
                          onChange={(e) => setInterviewerModel(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm"
                        >
                          {(options?.models || []).map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.name} ({m.key})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-slate-500">
                          考后评级模型（默认 Gemini 4 Neon）
                        </label>
                        <select
                          value={evaluatorModel}
                          onChange={(e) => setEvaluatorModel(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm"
                        >
                          {(options?.models || []).map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.name} ({m.key})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={focusTopic}
                        onChange={(e) => setFocusTopic(e.target.value)}
                        placeholder="可选考点主题，例如：Distributed Cache / React Hooks Scheduler"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm"
                      />
                      <button
                        onClick={handleGenerateFreshQuestionSet}
                        disabled={generatingSet}
                        className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {generatingSet ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        AI 生成新题（沙箱自检）
                      </button>
                    </div>
                  </div>
                </details>

                {/* 6. Pre-Exam Microphone Check */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${
                        micTester.isRecording
                          ? "bg-emerald-500/20 text-emerald-500"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">
                        考前麦克风检测（建议开考前确认拾音）
                      </div>
                      <div className="mt-1.5 w-44 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-75"
                          style={{ width: `${micTester.micLevel}%` }}
                        />
                      </div>
                      {micTester.micError && (
                        <p className="text-sm text-rose-500 mt-1">
                          {micTester.micError}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      micTester.isRecording
                        ? micTester.cancelRecording()
                        : micTester.startRecording()
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    {micTester.isRecording ? "停止检测" : "测试麦克风"}
                  </button>
                </div>

                {/* Primary Launch Button */}
                <button
                  onClick={() => handleCreateAndEnter()}
                  disabled={creating}
                  className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition"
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
            </div>

            {/* RIGHT 5 COLS: History & Redo Tracker */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-500" />
                    模拟考记录 & Redo 成长曲线
                  </h2>
                  <span className="text-sm text-slate-400">
                    共 {history.length} 场
                  </span>
                </div>

                {growthStats && (
                  <div className="mb-4 grid grid-cols-3 gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 text-center">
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

                {history.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-slate-400">
                    <ShieldCheck className="w-8 h-8 mx-auto opacity-50" />
                    <p className="text-sm">还没有模拟考记录</p>
                    <p className="text-sm">
                      左侧配置领域和模式后，即可开始你的第一场 Karat 全真模拟。
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                    {history.map((item) => {
                      const isDone = item.phase === "COMPLETED";
                      const isActive =
                        item.phase !== "COMPLETED" &&
                        item.phase !== "ABANDONED" &&
                        item.phase !== "EVALUATING";
                      return (
                        <div
                          key={item.session_uid}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 hover:border-indigo-400/50 transition"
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
                                <span>·</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded font-medium ${
                                    item.interview_language === "zh"
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                                  }`}
                                >
                                  {item.interview_language === "zh" ? "中文" : "EN"}
                                </span>
                                <span>·</span>
                                <span>
                                  {item.mode === "exam" ? "全真" : "训练"}
                                </span>
                                {item.parent_session_uid && (
                                  <span className="px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">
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

                            <div className="flex items-center gap-2">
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
                                    <RefreshCw className="w-3 h-3" />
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

              {/* Karat Alignment Legend */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-sm space-y-2.5">
                <div className="font-bold text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  对齐 Karat 官方四档评级体系
                </div>
                <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
                  <p>
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      Fast Track
                    </strong>{" "}
                    ：3 问完整或接近完成、隐藏用例高通过、复杂度准确、全英文沟通流畅。
                  </p>
                  <p>
                    <strong className="text-sky-600 dark:text-sky-400">
                      Invite to Next Round
                    </strong>{" "}
                    ：前 2 问稳定跑通、讨论扎实、英文沟通顺畅达标。
                  </p>
                  <p>
                    <strong className="text-amber-600 dark:text-amber-400">
                      Requires Further Review
                    </strong>{" "}
                    ：临界表现，存在边界遗漏、多次 Hint 依赖或英文表达卡顿。
                  </p>
                  <p>
                    <strong className="text-rose-600 dark:text-rose-400">
                      Do Not Pursue
                    </strong>{" "}
                    ：未产出可运行核心代码或基础概念/审题严重偏差。
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
