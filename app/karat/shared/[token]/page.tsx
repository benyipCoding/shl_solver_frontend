"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Download,
  FileText,
  Headphones,
  Languages,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquareText,
  Printer,
  Sparkles,
  Target,
  User,
  XCircle,
} from "lucide-react";

import { ThemeToggle } from "@/components/common/ThemeToggle";
import { KaratSharedReport } from "@/interfaces/karat";
import {
  downloadKaratReportMarkdown,
  printKaratReportAsPdf,
} from "@/utils/karatReportExport";

const DIMENSION_LABELS: Record<string, { label: string; desc: string }> = {
  problem_solving: {
    label: "Problem Solving & Design",
    desc: "需求澄清、方案拆解与边界处理",
  },
  working_code: {
    label: "Working Code & Tests",
    desc: "代码可运行性、隐藏用例通过率与清晰度",
  },
  complexity_analysis: {
    label: "Technical Discussion & Trade-offs",
    desc: "技术问答深度、工程权衡与边界思考",
  },
  autonomy_pacing: {
    label: "Autonomy & Pacing",
    desc: "独立解题能力、Hint 依赖度与时间把控",
  },
  english_communication: {
    label: "English Speaking & Reading",
    desc: "口语表达清晰度、术语与长题干审题",
  },
};

function tierVisual(rec: string) {
  switch (rec) {
    case "Fast Track":
      return {
        badge: "bg-emerald-500 text-white",
        border: "border-emerald-500/40 bg-emerald-500/5",
        desc: "超越 Karat 基准线，可直接快速推进至终面/Onsite。",
      };
    case "Invite to Next Round":
      return {
        badge: "bg-sky-600 text-white",
        border: "border-sky-500/40 bg-sky-500/5",
        desc: "稳定达到 Karat 录用推进标准，建议进入下一轮。",
      };
    case "Requires Further Review":
      return {
        badge: "bg-amber-500 text-white",
        border: "border-amber-500/40 bg-amber-500/5",
        desc: "临界表现，建议结合下方复盘明细针对性巩固。",
      };
    default:
      return {
        badge: "bg-rose-600 text-white",
        border: "border-rose-500/40 bg-rose-500/5",
        desc: "基础未达标，建议先结合复盘答案系统演练后重考。",
      };
  }
}

function discussionVerdictVisual(verdict: string) {
  switch (verdict) {
    case "strong":
      return {
        label: "高分达标 (Strong)",
        cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
    case "adequate":
      return {
        label: "基本过关 (Adequate)",
        cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
      };
    case "weak":
      return {
        label: "有待加强 (Needs Work)",
        cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    default:
      return {
        label: "未作答 / 跳过",
        cls: "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700",
      };
  }
}

function priorityBadgeStyle(priority: string) {
  if (priority === "P0") return "bg-rose-600 text-white";
  if (priority === "P1") return "bg-amber-500 text-white";
  return "bg-indigo-600 text-white";
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export default function KaratSharedReportPage() {
  const params = useParams<{ token: string }>();
  const [report, setReport] = useState<KaratSharedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "debrief" | "technical" | "english" | "transcript"
  >("debrief");
  const [expandedPrompts, setExpandedPrompts] = useState<Record<number, boolean>>({});
  const [expandedBuggyStarter, setExpandedBuggyStarter] = useState<
    Record<number, boolean>
  >({});
  const [copiedPart, setCopiedPart] = useState<number | null>(null);

  useEffect(() => {
    const token = params?.token;
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/karat/shared/${encodeURIComponent(token)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "该分享链接不存在或已被创建者关闭");
          setLoading(false);
          return;
        }
        setReport(data as KaratSharedReport);
        setLoading(false);
      } catch {
        if (!active) return;
        setError("加载分享报告失败，请稍后刷新重试");
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [params?.token]);

  const handleCopySolution = async (partNumber: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPart(partNumber);
      toast.success(`Part ${partNumber} 参考答案已复制`);
      setTimeout(
        () => setCopiedPart((cur) => (cur === partNumber ? null : cur)),
        1800
      );
    } catch {
      toast.error("复制失败");
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    try {
      printKaratReportAsPdf(report, { candidateName: report.candidate_name });
    } catch {
      toast.error("唤起 PDF 打印失败");
    }
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    downloadKaratReportMarkdown(report, { candidateName: report.candidate_name });
    toast.success("已导出 Markdown 报告");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <Loader2 className="w-9 h-9 animate-spin text-indigo-500" />
        <p className="text-base font-semibold">正在加载 Karat 分享评估报告...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="p-4 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <Lock className="w-10 h-10 text-slate-500 mx-auto" />
        </div>
        <h1 className="text-xl font-bold">无法访问该分享报告</h1>
        <p className="text-sm text-slate-500 max-w-md">
          {error || "该分享链接无效或已被创建者关闭。"}
        </p>
      </div>
    );
  }

  const tier = tierVisual(report.karat_recommendation);
  const debrief = report.debrief;
  const discussionReviews = debrief?.discussion_reviews ?? [];
  const actionPlan = debrief?.next_attempt_plan ?? [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sticky Read-Only Shared Header */}
      <nav className="sticky top-0 z-40 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold leading-tight truncate">
                  Karat 模拟面试评估报告
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-sm font-semibold shrink-0">
                  只读分享页
                </span>
              </div>
              <p className="text-sm text-slate-500 truncate flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>{report.candidate_name}</span>
                <span>·</span>
                <span className="truncate">
                  {report.question_title} ({report.domain.toUpperCase()} /{" "}
                  {report.level.toUpperCase()} / {report.language.toUpperCase()})
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Printer className="w-4 h-4" />
              导出 PDF
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center gap-1.5 transition"
            >
              <Download className="w-4 h-4" />
              导出 Markdown
            </button>
            <ThemeToggle />
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Hero Score Card */}
        <section className={`rounded-2xl border p-6 shadow-sm ${tier.border}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`px-3.5 py-1 rounded-full text-sm font-bold tracking-wide shadow-sm ${tier.badge}`}
                >
                  {report.karat_recommendation}
                </span>
                <span className="inline-flex items-center gap-1 text-sm px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold">
                  <User className="w-3.5 h-3.5 text-indigo-500" />
                  {report.candidate_name}
                </span>
                <span className="text-sm px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium">
                  {report.interview_language === "zh" ? "全中文模拟" : "全英文模拟"}
                </span>
                <span className="text-sm px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium">
                  {report.mode === "exam" ? "全真无字幕模式" : "备考训练模式"}
                </span>
                <span
                  className={`text-sm px-2.5 py-1 rounded-full border font-medium ${
                    report.coding_style === "debug_modify"
                      ? "bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300"
                      : "bg-white/80 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {report.coding_style === "debug_modify"
                    ? "已有代码排错改造"
                    : "从零递进实现"}
                </span>
                <span className="text-sm text-slate-500 flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  用时 {formatDuration(report.duration_used_seconds)} · Hint ×
                  {report.hint_count}
                </span>
                {(report.ai_assist_count ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-sm font-semibold">
                    <Bot className="w-4 h-4" />
                    含 AI 辅助作答 ×{report.ai_assist_count}
                  </span>
                )}
                {report.integrity_summary &&
                  (report.integrity_summary.integrity_level === "high" &&
                  (report.ai_assist_count ?? 0) === 0 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      独立专注完成
                    </span>
                  ) : report.integrity_summary.away_count > 0 ||
                    report.integrity_summary.external_paste_count > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      专注度参考：
                      {report.integrity_summary.away_count > 0 &&
                        `切屏 ${report.integrity_summary.away_count}次(${report.integrity_summary.away_total_seconds}s)`}
                      {report.integrity_summary.away_count > 0 &&
                        report.integrity_summary.external_paste_count > 0 &&
                        " · "}
                      {report.integrity_summary.external_paste_count > 0 &&
                        `外部粘贴 ${report.integrity_summary.external_paste_count}次`}
                    </span>
                  ) : null)}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {tier.desc}
              </p>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 max-w-3xl">
                {report.executive_summary}
              </p>
            </div>

            <div className="shrink-0 flex flex-col items-center justify-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-8 py-5 shadow-sm">
              <span className="text-sm text-slate-500 font-medium">综合得分</span>
              <span className="text-4xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                {report.overall_score}
              </span>
              <span className="text-sm text-slate-400 mt-0.5">/ 100</span>
            </div>
          </div>
        </section>

        {/* 5-Axis Dimension Breakdown */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <h2 className="text-base font-bold mb-4 flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-500" />
            五维能力信号评分（Karat 1.0 – 4.0 Scale）
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {Object.entries(DIMENSION_LABELS).map(([key, meta]) => {
              const score = Number(report.dimension_scores?.[key] ?? 0);
              const pct = Math.min(100, Math.max(0, (score / 4) * 100));
              const barColor =
                score >= 3.4
                  ? "bg-emerald-500"
                  : score >= 2.7
                    ? "bg-sky-500"
                    : score >= 2.0
                      ? "bg-amber-500"
                      : "bg-rose-500";
              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold leading-snug">
                      {meta.label}
                    </span>
                    <span className="text-lg font-extrabold font-mono">
                      {score.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-sm text-slate-500">{meta.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Read-Only Detail Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setActiveTab("debrief")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-1.5 transition ${
              activeTab === "debrief"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Target className="w-4 h-4" />
            提分复盘 & 口语问答精讲
          </button>
          <button
            onClick={() => setActiveTab("technical")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-1.5 transition ${
              activeTab === "technical"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Code2 className="w-4 h-4" />
            编程题精讲 & 代码对比
          </button>
          <button
            onClick={() => setActiveTab("english")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-1.5 transition ${
              activeTab === "english"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Languages className="w-4 h-4" />
            {report.interview_language === "zh"
              ? "沟通复盘 & 英文升级"
              : "英语口语 & 审题诊断"}
          </button>
          <button
            onClick={() => setActiveTab("transcript")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-1.5 transition ${
              activeTab === "transcript"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <MessageSquareText className="w-4 h-4" />
            完整逐字稿（{report.transcript.length} 轮）
          </button>
        </div>

        {/* TAB 1: Debrief & Discussion Review */}
        {activeTab === "debrief" && (
          <div className="space-y-6">
            {debrief?.pacing_diagnosis && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-2.5">
                <h2 className="text-base font-bold flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                  <Clock className="w-4 h-4" />
                  Karat 考试节奏与时间分配诊断
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {debrief.pacing_diagnosis}
                </p>
              </section>
            )}

            {actionPlan.length > 0 && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Target className="w-4 h-4 text-rose-500" />
                  下次考试 Top {actionPlan.length} 提分行动清单
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {actionPlan.map((item, idx) => (
                    <div
                      key={`${item.priority}-${idx}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-sm font-bold ${priorityBadgeStyle(
                              item.priority
                            )}`}
                          >
                            {item.priority}
                          </span>
                          <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                            {item.category}
                          </span>
                        </div>
                        <h3 className="text-base font-bold leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {item.action}
                        </p>
                      </div>
                      {item.karat_rule && (
                        <div className="rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 text-sm text-indigo-700 dark:text-indigo-300">
                          <strong className="font-semibold">Karat 机制：</strong>
                          {item.karat_rule}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-4">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                口语技术问答逐题复盘（Discussion Review）
              </h2>
              {discussionReviews.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">
                  该场考试未包含口语技术问答环节。
                </div>
              ) : (
                discussionReviews.map((dq, idx) => {
                  const v = discussionVerdictVisual(dq.verdict);
                  return (
                    <div
                      key={dq.question_id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 text-sm font-bold">
                            技术问答 Q{idx + 1}
                          </span>
                          <h3 className="text-base font-bold">{dq.topic}</h3>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-sm font-semibold border ${v.cls}`}
                        >
                          {v.label}
                        </span>
                      </div>

                      {(dq.prompt_zh || dq.prompt_en) && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-sm">
                          {dq.prompt_zh && (
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {dq.prompt_zh}
                            </p>
                          )}
                          {dq.prompt_en && (
                            <p className="text-slate-600 dark:text-slate-400">
                              {dq.prompt_en}
                            </p>
                          )}
                        </div>
                      )}

                      {dq.candidate_answer_summary && (
                        <div className="text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white">
                            候选人作答回顾：
                          </span>
                          {dq.candidate_answer_summary}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
                          <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            已命中采分点（{dq.covered_points.length}）
                          </div>
                          {dq.covered_points.length === 0 ? (
                            <p className="text-sm text-slate-500">
                              本次暂未命中核心采分点
                            </p>
                          ) : (
                            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                              {dq.covered_points.map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
                          <div className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4" />
                            遗漏 / 待补充采分点（{dq.missed_points.length}）
                          </div>
                          {dq.missed_points.length === 0 ? (
                            <p className="text-sm text-emerald-600 dark:text-emerald-400">
                              核心采分点均已覆盖！
                            </p>
                          ) : (
                            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                              {dq.missed_points.map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      {(dq.better_answer_zh || dq.better_answer_en) && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {dq.better_answer_zh && (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2">
                              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                中文结构化高分范例
                              </div>
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                {dq.better_answer_zh}
                              </p>
                            </div>
                          )}
                          {dq.better_answer_en && (
                            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2">
                              <div className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                                真实英文 Karat 高分口播范例
                              </div>
                              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                                {dq.better_answer_en}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Technical Coding Breakdown */}
        {activeTab === "technical" && (
          <div className="space-y-5">
            {report.part_breakdown.map((part) => {
              const isPromptExpanded = Boolean(expandedPrompts[part.part_number]);
              const failedCases = part.failed_cases ?? [];
              const tips = part.improvement_tips ?? [];
              return (
                <div
                  key={part.part_number}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-sm font-bold">
                        Part {part.part_number}
                      </span>
                      <h3 className="font-bold text-base">{part.title}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {report.ai_assisted_parts?.includes(part.part_number) && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 font-semibold">
                          <Bot className="w-3.5 h-3.5" />
                          AI辅助代码
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          part.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                            : part.status === "partial"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {part.status === "completed"
                          ? "已完成"
                          : part.status === "partial"
                            ? "部分通过"
                            : "未作答"}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono">
                        可见样例 {part.visible_passed}/{part.visible_total}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono">
                        隐藏用例 {part.hidden_passed}/{part.hidden_total}
                      </span>
                    </div>
                  </div>

                  {part.prompt_markdown && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPrompts((prev) => ({
                            ...prev,
                            [part.part_number]: !prev[part.part_number],
                          }))
                        }
                        className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800/60 flex items-center justify-between text-sm font-semibold text-slate-700 dark:text-slate-300 transition"
                      >
                        <span>
                          {isPromptExpanded ? "收起原题题干" : "展开查看原题题干"}
                        </span>
                        {isPromptExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      {isPromptExpanded && (
                        <div className="p-4 text-sm prose prose-sm dark:prose-invert max-w-none bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {part.prompt_markdown}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                  )}

                  {failedCases.length > 0 && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2.5">
                      <div className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                        <XCircle className="w-4 h-4" />
                        未通过的隐藏用例明细（{failedCases.length} 个）
                      </div>
                      <div className="space-y-2">
                        {failedCases.map((fc, i) => (
                          <div
                            key={`${fc.name}-${i}`}
                            className="rounded-lg bg-white/80 dark:bg-slate-950/70 border border-rose-500/20 p-3 text-sm font-mono space-y-1"
                          >
                            <div className="font-bold text-rose-600 dark:text-rose-400">
                              Case: {fc.name}
                            </div>
                            {fc.error ? (
                              <div className="text-rose-700 dark:text-rose-300 whitespace-pre-wrap">
                                Error: {fc.error}
                              </div>
                            ) : (
                              <>
                                <div className="text-emerald-700 dark:text-emerald-300">
                                  Expected: {fc.expected ?? "N/A"}
                                </div>
                                <div className="text-amber-700 dark:text-amber-300">
                                  Actual: {fc.actual ?? "N/A"}
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {part.feedback && (
                    <div className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 leading-relaxed">
                      <strong className="font-bold text-slate-900 dark:text-white">
                        考官点评：
                      </strong>
                      {part.feedback}
                    </div>
                  )}

                  {(part.approach_walkthrough || tips.length > 0) && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {part.approach_walkthrough && (
                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-1.5">
                          <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <Lightbulb className="w-4 h-4" />
                            参考思路精讲
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                            {part.approach_walkthrough}
                          </p>
                        </div>
                      )}
                      {tips.length > 0 && (
                        <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4 space-y-1.5">
                          <div className="text-sm font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                            <Target className="w-4 h-4" />
                            具体改进建议
                          </div>
                          <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                            {tips.map((tip, i) => (
                              <li key={i}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {part.debug_starter_code && (
                    <div className="rounded-xl border border-amber-500/30 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBuggyStarter((prev) => ({
                            ...prev,
                            [part.part_number]: !prev[part.part_number],
                          }))
                        }
                        className="w-full px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/15 flex items-center justify-between text-sm font-semibold text-amber-800 dark:text-amber-200 transition"
                      >
                        <span>
                          {expandedBuggyStarter[part.part_number]
                            ? "收起原始带缺陷代码（排错起点）"
                            : "展开查看原始带缺陷代码（排错起点）"}
                        </span>
                        {expandedBuggyStarter[part.part_number] ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      {expandedBuggyStarter[part.part_number] && (
                        <pre className="p-4 bg-slate-950 text-amber-100 text-sm overflow-x-auto max-h-80 font-mono border-t border-amber-500/20">
                          {part.debug_starter_code}
                        </pre>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-slate-500">
                        候选人提交代码
                      </div>
                      <pre className="rounded-xl bg-slate-950 text-slate-200 p-4 text-sm font-mono overflow-x-auto max-h-96 border border-slate-800">
                        {part.candidate_code?.trim() || "// (未作答)"}
                      </pre>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                          参考实现（{report.language.toUpperCase()}）
                        </span>
                        {part.reference_solution?.trim() && (
                          <button
                            onClick={() =>
                              handleCopySolution(
                                part.part_number,
                                part.reference_solution
                              )
                            }
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-1 transition"
                          >
                            {copiedPart === part.part_number ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-500" />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                复制参考答案
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <pre className="rounded-xl bg-slate-950 text-emerald-200 p-4 text-sm font-mono overflow-x-auto max-h-96 border border-emerald-900/50">
                        {part.reference_solution?.trim() || "// N/A"}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: English / Communication Diagnostics */}
        {activeTab === "english" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-2">
                <h3 className="font-bold text-sm flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-4 h-4" />
                  口语流畅度与 Think Aloud 诊断
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {report.english_diagnostics.fluency_summary}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-2">
                <h3 className="font-bold text-sm flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <BookOpenCheck className="w-4 h-4" />
                  工程专业术语评估
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {report.english_diagnostics.vocabulary_feedback}
                </p>
              </div>
            </div>

            {report.english_diagnostics.speaking_upgrades.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h3 className="font-bold text-base">地道表达升级建议</h3>
                <div className="space-y-3">
                  {report.english_diagnostics.speaking_upgrades.map((u, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                    >
                      <div className="text-sm text-slate-500">
                        <span className="font-semibold text-rose-500">原话：</span>
                        <span className="italic">&quot;{u.original_quote}&quot;</span>
                      </div>
                      <div className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                        <span className="font-bold">推荐地道表达：</span>
                        &quot;{u.improved_expression}&quot;
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {u.reason}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                题干审题漏点追踪
              </h3>
              {report.english_diagnostics.reading_misses.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  本次未发现明显的题干约束漏读问题。
                </div>
              ) : (
                <div className="space-y-3">
                  {report.english_diagnostics.reading_misses.map((m, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-500/30 p-4 space-y-1"
                    >
                      <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                        Part {m.part_number} · 漏读约束：{m.missed_constraint}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        影响：{m.impact}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: Full Transcript */}
        {activeTab === "transcript" && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            {report.transcript.length === 0 ? (
              <p className="text-sm text-slate-500">本次面试暂无语音对话记录。</p>
            ) : (
              report.transcript.map((turn) => (
                <div
                  key={`${turn.seq}-${turn.role}`}
                  className={`rounded-xl p-4 border text-sm leading-relaxed ${
                    turn.role === "interviewer"
                      ? "bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800"
                      : "bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-500/30 ml-6"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500 mb-1.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      <span>
                        {turn.role === "interviewer"
                          ? "Karat Interview Engineer"
                          : `Candidate (${report.candidate_name})`}
                      </span>
                      {turn.hint_level > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-sm">
                          Hint Level {turn.hint_level}
                        </span>
                      )}
                      {turn.ai_assisted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-sm font-semibold">
                          <Bot className="w-3.5 h-3.5" />
                          AI辅助
                        </span>
                      )}
                    </span>
                    <span className="font-mono">
                      {formatDuration(turn.elapsed_seconds)} · {turn.phase}
                    </span>
                  </div>
                  <p>{turn.text}</p>
                </div>
              ))
            )}
          </div>
        )}

        <footer className="pt-4 pb-8 text-center text-sm text-slate-400 flex items-center justify-center gap-2">
          <FileText className="w-4 h-4" />
          <span>本页为 Karat AI 模拟面试只读分享报告（内容不可修改，创建者可随时关闭分享）</span>
        </footer>
      </main>
    </div>
  );
}
