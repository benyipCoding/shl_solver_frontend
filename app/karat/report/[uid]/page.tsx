"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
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
  ExternalLink,
  FileCode2,
  Languages,
  Lightbulb,
  Link2,
  Link2Off,
  Loader2,
  MessageSquareText,
  Printer,
  RefreshCw,
  Share2,
  Sparkles,
  Target,
  TrendingUp,
  Volume2,
  XCircle,
} from "lucide-react";

import UserHeaderActions from "@/components/common/UserHeaderActions";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import KaratDebriefCoachPanel from "@/components/karat/KaratDebriefCoachPanel";
import { useFetch } from "@/context/FetchContext";
import {
  DebriefCoachMessage,
  KaratEvaluationReport,
  KaratShareStatus,
} from "@/interfaces/karat";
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
    desc: "全英文口语表达清晰度、术语与长题干审题",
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
        desc: "临界表现，建议先按下方「考后复盘清单」吃透薄弱项后再发起 Redo 重考。",
      };
    default:
      return {
        badge: "bg-rose-600 text-white",
        border: "border-rose-500/40 bg-rose-500/5",
        desc: "首次模考不理想完全正常！先逐项看完参考答案、高分话术并向 AI 复盘私教追问，下一次就会明显进步。",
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
  switch (priority) {
    case "P0":
      return "bg-rose-600 text-white";
    case "P1":
      return "bg-amber-500 text-white";
    default:
      return "bg-indigo-600 text-white";
  }
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export default function KaratReportPage() {
  const params = useParams<{ uid: string }>();
  const router = useRouter();
  const { customFetch } = useFetch();

  const [report, setReport] = useState<KaratEvaluationReport | null>(null);
  const [coachMessages, setCoachMessages] = useState<DebriefCoachMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingEval, setPendingEval] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "debrief" | "technical" | "english" | "coach" | "transcript"
  >("debrief");
  const [redoing, setRedoing] = useState(false);
  const [regeneratingDebrief, setRegeneratingDebrief] = useState(false);
  const [expandedPrompts, setExpandedPrompts] = useState<Record<number, boolean>>({});
  const [expandedBuggyStarter, setExpandedBuggyStarter] = useState<
    Record<number, boolean>
  >({});
  const [copiedPart, setCopiedPart] = useState<number | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [pendingCoachPrompt, setPendingCoachPrompt] = useState<{
    text: string;
    focusContext?: string;
    nonce: number;
  } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadReport = useCallback(async () => {
    const uid = params?.uid;
    if (!uid) return;
    try {
      const res = await customFetch(`/api/karat/sessions/${uid}/report`, {}, true);
      if (res.status === 202) {
        setPendingEval(true);
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "无法加载评估报告");
        setLoading(false);
        return;
      }
      setReport(data);
      setCoachMessages(Array.isArray(data.debrief_chat) ? data.debrief_chat : []);
      setPendingEval(false);
      setLoading(false);
    } catch {
      setError("加载报告失败，请稍后刷新");
      setLoading(false);
    }
  }, [customFetch, params?.uid]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (!pendingEval) return;
    const id = setInterval(() => {
      loadReport();
    }, 3000);
    return () => clearInterval(id);
  }, [pendingEval, loadReport]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleRedo = async (targetLanguage?: "en" | "zh") => {
    if (!report) return;
    setRedoing(true);
    try {
      const res = await customFetch(
        "/api/karat/sessions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            domain: report.domain,
            level: report.level,
            template_type: report.template_type || "coding_1",
            interview_language: targetLanguage ?? report.interview_language ?? "en",
            mode: report.mode,
            coding_style: "random",
            language: report.language,
            redo_from_session_uid: report.session_uid,
          }),
        },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "发起 Redo 失败");
        return;
      }
      router.push(`/karat/session/${data.session_uid}`);
    } catch {
      toast.error("发起 Redo 异常");
    } finally {
      setRedoing(false);
    }
  };

  const handleRegenerateDebrief = async () => {
    if (!report || regeneratingDebrief) return;
    setRegeneratingDebrief(true);
    try {
      const res = await customFetch(
        `/api/karat/sessions/${report.session_uid}/debrief/regenerate`,
        { method: "POST" },
        true
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "生成深度复盘失败");
        return;
      }
      setReport(data);
      setCoachMessages(Array.isArray(data.debrief_chat) ? data.debrief_chat : []);
      toast.success("AI 深度复盘已生成！");
    } catch {
      toast.error("深度复盘生成异常，请稍后重试");
    } finally {
      setRegeneratingDebrief(false);
    }
  };

  const handleSpeakSample = async (
    key: string,
    text: string,
    language: "en" | "zh" = "en"
  ) => {
    if (!report || !text.trim()) return;

    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (speakingKey === key) {
      setSpeakingKey(null);
      return;
    }

    setSpeakingKey(key);
    try {
      const res = await fetch(
        `/api/karat/sessions/${encodeURIComponent(report.session_uid)}/debrief/speak`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ text: text.slice(0, 1100), language }),
        }
      );
      if (res.ok && res.headers.get("content-type")?.includes("audio")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setSpeakingKey((cur) => (cur === key ? null : cur));
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          setSpeakingKey((cur) => (cur === key ? null : cur));
        };
        await audio.play();
        return;
      }
      throw new Error("TTS fallback");
    } catch {
      // Graceful fallback to browser SpeechSynthesis
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = language === "zh" ? "zh-CN" : "en-US";
        utter.rate = 0.98;
        utter.onend = () => setSpeakingKey((cur) => (cur === key ? null : cur));
        utter.onerror = () => setSpeakingKey((cur) => (cur === key ? null : cur));
        window.speechSynthesis.speak(utter);
      } else {
        setSpeakingKey(null);
        toast.error("当前浏览器不支持示范朗读");
      }
    }
  };

  const handleAskCoachAbout = (promptText: string, focusContext?: string) => {
    setActiveTab("coach");
    setPendingCoachPrompt({
      text: promptText,
      focusContext,
      nonce: Date.now(),
    });
  };

  const handleCopySolution = async (partNumber: number, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPart(partNumber);
      toast.success(`Part ${partNumber} 参考答案已复制`);
      setTimeout(() => setCopiedPart((cur) => (cur === partNumber ? null : cur)), 1800);
    } catch {
      toast.error("复制失败");
    }
  };

  const buildShareUrl = (token?: string | null): string => {
    if (!token || typeof window === "undefined") return "";
    return `${window.location.origin}/karat/shared/${token}`;
  };

  const handleToggleOrEnableShare = async () => {
    if (!report || shareBusy) return;
    if (report.is_shared && report.share_token) {
      setShareOpen((v) => !v);
      return;
    }
    setShareBusy(true);
    try {
      const res = await customFetch(
        `/api/karat/sessions/${report.session_uid}/share`,
        { method: "POST" },
        true
      );
      const data = (await res.json()) as KaratShareStatus & { error?: string };
      if (!res.ok || !data.share_token) {
        toast.error(data.error || "生成分享链接失败");
        return;
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              is_shared: true,
              share_token: data.share_token,
              shared_at: data.shared_at ?? null,
            }
          : prev
      );
      setShareOpen(true);
      const url = buildShareUrl(data.share_token);
      if (url) {
        try {
          await navigator.clipboard.writeText(url);
          setCopiedShareLink(true);
          setTimeout(() => setCopiedShareLink(false), 2000);
          toast.success("已开启只读分享，链接已复制到剪贴板");
        } catch {
          toast.success("已开启只读分享链接");
        }
      }
    } catch {
      toast.error("开启分享失败，请重试");
    } finally {
      setShareBusy(false);
    }
  };

  const handleCopyShareUrl = async () => {
    const url = buildShareUrl(report?.share_token);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      toast.success("分享链接已复制");
      setTimeout(() => setCopiedShareLink(false), 1800);
    } catch {
      toast.error("复制失败，请手动复制");
    }
  };

  const handleRevokeShare = async () => {
    if (!report || shareBusy) return;
    setShareBusy(true);
    try {
      const res = await customFetch(
        `/api/karat/sessions/${report.session_uid}/share`,
        { method: "DELETE" },
        true
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "关闭分享失败");
        return;
      }
      setReport((prev) =>
        prev
          ? { ...prev, is_shared: false, share_token: null, shared_at: null }
          : prev
      );
      setShareOpen(false);
      toast.success("已关闭分享，原链接立即失效");
    } catch {
      toast.error("关闭分享失败");
    } finally {
      setShareBusy(false);
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    setExportMenuOpen(false);
    try {
      printKaratReportAsPdf(report);
    } catch {
      toast.error("唤起 PDF 打印失败");
    }
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    setExportMenuOpen(false);
    downloadKaratReportMarkdown(report);
    toast.success("已导出 Markdown 报告");
  };

  if (loading || pendingEval) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <Loader2 className="w-9 h-9 animate-spin text-indigo-500" />
        <h2 className="text-lg font-bold">
          {pendingEval
            ? "AI 考官与复盘私教正在生成你的深度评估报告..."
            : "正在加载评估报告..."}
        </h2>
        <p className="text-sm text-slate-500 max-w-md">
          正在核对隐藏测试用例通过率、逐题整理参考答案与高分示范话术，页面将自动刷新。
        </p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <XCircle className="w-10 h-10 text-rose-500" />
        <p className="text-base font-medium">{error || "未找到评估报告"}</p>
        <Link
          href="/karat"
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
        >
          返回 Karat 备考大厅
        </Link>
      </div>
    );
  }

  const tier = tierVisual(report.karat_recommendation);
  const debrief = report.debrief;
  const discussionReviews = debrief?.discussion_reviews ?? [];
  const actionPlan = debrief?.next_attempt_plan ?? [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <nav className="sticky top-0 z-40 backdrop-blur-md bg-white/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/karat"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base font-bold leading-tight truncate">
                Karat 模拟面试评估与深度复盘
              </h1>
              <p className="text-sm text-slate-500 truncate">
                {report.question_title} · {report.domain.toUpperCase()} /{" "}
                {report.level.toUpperCase()} · {report.language.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Share Read-Only Link Button */}
            <button
              type="button"
              onClick={handleToggleOrEnableShare}
              disabled={shareBusy}
              className={`px-3 py-2 rounded-lg text-sm font-semibold border flex items-center gap-1.5 transition ${
                report.is_shared
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                  : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title="生成免登录的只读分享链接发给同事或面试官查看，可随时关闭"
            >
              {shareBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              {report.is_shared ? "已开启分享" : "分享结果"}
            </button>

            {/* Export PDF / Markdown Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                导出报告
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>
              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-50 space-y-1">
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-start gap-2.5 transition"
                    >
                      <Printer className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-sm font-semibold">导出 PDF / 打印</div>
                        <div className="text-sm text-slate-500">
                          白底 A4 完整排版报告
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-start gap-2.5 transition"
                    >
                      <FileCode2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-sm font-semibold">
                          导出 Markdown (.md)
                        </div>
                        <div className="text-sm text-slate-500">
                          适合飞书 / Notion / 归档
                        </div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>

            {report.interview_language === "zh" && (
              <button
                onClick={() => handleRedo("en")}
                disabled={redoing}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm transition"
              >
                <Sparkles className="w-4 h-4" />
                切全英文 Redo
              </button>
            )}
            <button
              onClick={() => handleRedo()}
              disabled={redoing}
              className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              {redoing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {report.interview_language === "zh"
                ? "复盘后再考一次"
                : "发起 Karat Redo"}
            </button>
            <ThemeToggle />
            <UserHeaderActions />
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Inline Active Share Link Management Bar */}
        {shareOpen && report.is_shared && report.share_token && (
          <section className="rounded-2xl border border-emerald-500/35 bg-emerald-500/5 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                <Link2 className="w-4 h-4 shrink-0" />
                只读分享链接已生效（无需登录即可查看，已自动隐藏你的邮箱与 AI 私教对话）
              </div>
              <input
                type="text"
                readOnly
                value={buildShareUrl(report.share_token)}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-emerald-500/30 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-sm text-slate-700 dark:text-slate-200 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-1.5 transition"
              >
                {copiedShareLink ? (
                  <>
                    <Check className="w-4 h-4" />
                    已复制
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    复制链接
                  </>
                )}
              </button>
              <a
                href={`/karat/shared/${report.share_token}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-4 h-4" />
                预览
              </a>
              <button
                type="button"
                onClick={handleRevokeShare}
                disabled={shareBusy}
                className="px-3 py-2 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-center gap-1.5 transition"
              >
                <Link2Off className="w-4 h-4" />
                关闭分享
              </button>
            </div>
          </section>
        )}
        {/* Hero Score & Karat 4-Tier Alignment Card */}
        <section className={`rounded-2xl border p-6 shadow-sm ${tier.border}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`px-3.5 py-1 rounded-full text-sm font-bold tracking-wide shadow-sm ${tier.badge}`}
                >
                  {report.karat_recommendation}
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
                {report.integrity_summary && (
                  report.integrity_summary.integrity_level === "high" &&
                  (report.ai_assist_count ?? 0) === 0 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      独立专注完成
                    </span>
                  ) : (report.integrity_summary.away_count > 0 ||
                      report.integrity_summary.external_paste_count > 0) ? (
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
                  ) : null
                )}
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

          {/* Redo Comparison Banner */}
          {report.parent_comparison && (
            <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <TrendingUp className="w-4 h-4 text-violet-500" />
                <span className="font-semibold">Redo 进步对比：</span>
                <span>
                  上次评级{" "}
                  <strong>{report.parent_comparison.parent_recommendation}</strong>（
                  {report.parent_comparison.parent_overall_score} 分）→ 本次{" "}
                  <strong>{report.karat_recommendation}</strong>（
                  {report.overall_score} 分）
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-bold ${
                    report.parent_comparison.score_delta >= 0
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                  }`}
                >
                  {report.parent_comparison.score_delta >= 0 ? "+" : ""}
                  {report.parent_comparison.score_delta} 分
                </span>
              </div>
              <Link
                href={`/karat/report/${report.parent_comparison.parent_session_uid}`}
                className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
              >
                查看上次报告 <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          )}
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

        {/* Legacy Report Upgrade Banner */}
        {!report.has_ai_debrief && (
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-base font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                升级本场历史报告为「AI 深度复盘版」
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                该场评估生成于深度复盘上线前，点击一键补全即可获得逐题口语高分示范、编程最优解拆解与下次 Top 3 提分清单。
              </p>
            </div>
            <button
              onClick={handleRegenerateDebrief}
              disabled={regeneratingDebrief}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2 shrink-0 shadow-sm transition"
            >
              {regeneratingDebrief ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {regeneratingDebrief ? "正在生成深度复盘..." : "一键生成 AI 深度复盘"}
            </button>
          </div>
        )}

        {/* Detail Tabs */}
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
            onClick={() => setActiveTab("coach")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 flex items-center gap-1.5 transition ${
              activeTab === "coach"
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Bot className="w-4 h-4" />
            AI 1对1 复盘私教
            {coachMessages.length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-sm">
                {Math.ceil(coachMessages.length / 2)}
              </span>
            )}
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

        {/* TAB 1: Post-Interview Debrief Action Plan & Discussion Walkthrough */}
        {activeTab === "debrief" && (
          <div className="space-y-6">
            {/* Pacing & Karat Mechanics Diagnosis */}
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

            {/* Next-Attempt Top 3 Action Plan */}
            {actionPlan.length > 0 && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-rose-500" />
                    下次考试 Top {actionPlan.length} 提分行动清单（练完直接提档）
                  </h2>
                  <button
                    onClick={() =>
                      handleAskCoachAbout(
                        "请帮我把这份 Top 3 提分清单拆成考前 15 分钟可直接对照执行的 Checklist。",
                        "Next Attempt Action Plan"
                      )
                    }
                    className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  >
                    <Bot className="w-4 h-4" />
                    让 AI 私教制定考前 15 分钟演练清单 →
                  </button>
                </div>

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

            {/* Technical Discussion Question-by-Question Review */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  口语技术问答逐题复盘 & 高分回答示范（Discussion Review）
                </h2>
                <span className="text-sm text-slate-500">
                  对照官方采分点与英文满分口播范例，支持一键试听跟读
                </span>
              </div>

              {discussionReviews.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500">
                  该题组未包含口语技术问答环节（纯编程冲刺模板）。你可以直接切换到「编程题精讲 & 代码对比」或「AI 1对1 复盘私教」进行深度复盘。
                </div>
              ) : (
                discussionReviews.map((dq, idx) => {
                  const v = discussionVerdictVisual(dq.verdict);
                  const speakId = `dq-${dq.question_id}`;
                  return (
                    <div
                      key={dq.question_id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
                    >
                      {/* Question Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 text-sm font-bold">
                              技术问答 Q{idx + 1}
                            </span>
                            <h3 className="text-base font-bold">{dq.topic}</h3>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-sm font-semibold border ${v.cls}`}
                          >
                            {v.label}
                          </span>
                          <button
                            onClick={() =>
                              handleAskCoachAbout(
                                `请针对技术问答 Q${idx + 1}（${dq.topic}）帮我深入复盘：如果面试官继续追问更底层的权衡或线上故障场景，我该怎么回答？`,
                                `Discussion Q${idx + 1}: ${dq.topic}`
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-sm font-semibold flex items-center gap-1 transition"
                          >
                            <Bot className="w-4 h-4" />
                            追问私教
                          </button>
                        </div>
                      </div>

                      {/* Original Prompt (EN + ZH) */}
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

                      {/* Candidate Summary */}
                      {dq.candidate_answer_summary && (
                        <div className="text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white">
                            你的作答回顾：
                          </span>
                          {dq.candidate_answer_summary}
                        </div>
                      )}

                      {/* Covered vs Missed Rubric Points */}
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

                      {/* High-Scoring Model Answers (ZH + EN with TTS playback) */}
                      {(dq.better_answer_zh || dq.better_answer_en) && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {dq.better_answer_zh && (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2">
                              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                更好的回答方式（中文结构化范例）
                              </div>
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                {dq.better_answer_zh}
                              </p>
                            </div>
                          )}

                          {dq.better_answer_en && (
                            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                                  真实英文 Karat 高分口播范例（45–60s）
                                </span>
                                <button
                                  onClick={() =>
                                    handleSpeakSample(speakId, dq.better_answer_en, "en")
                                  }
                                  className={`px-3 py-1 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition ${
                                    speakingKey === speakId
                                      ? "bg-indigo-600 text-white"
                                      : "bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                                  }`}
                                >
                                  <Volume2 className="w-4 h-4" />
                                  {speakingKey === speakId ? "停止朗读" : "听英文示范"}
                                </button>
                              </div>
                              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                                {dq.better_answer_en}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {dq.coaching_tip && (
                        <div className="rounded-xl bg-violet-500/10 border border-violet-500/20 px-4 py-3 text-sm text-violet-800 dark:text-violet-200">
                          <strong className="font-bold">私教一句话点拨：</strong>
                          {dq.coaching_tip}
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
                      <button
                        onClick={() =>
                          handleAskCoachAbout(
                            `请针对 Part ${part.part_number}（${part.title}），逐行讲解参考答案为什么是最优解，并指出我提交的代码该如何改进。`,
                            `Coding Part ${part.part_number}: ${part.title}`
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-1 transition"
                      >
                        <Bot className="w-4 h-4" />
                        向 AI 私教逐行学这题
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Full Original Prompt */}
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
                          {isPromptExpanded
                            ? "收起完整原题题干"
                            : "展开查看完整原题题干（含未解锁题目要求）"}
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

                  {/* Failed Hidden Test Cases Details */}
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

                  {/* AI Critique + Optimal Walkthrough + Improvement Tips */}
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
                            最优解题思路精讲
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
                            针对你代码的具体改进建议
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

                  {/* Original Buggy Legacy Code (Debug & Modify mode) */}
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
                            ? "收起本 Part 原始带缺陷代码（排错起点）"
                            : "展开查看本 Part 原始带缺陷代码（对照你修复了哪些 Bug）"}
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

                  {/* Side-by-side Code Diff */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-slate-500">
                        你的提交代码
                      </div>
                      <pre className="rounded-xl bg-slate-950 text-slate-200 p-4 text-sm font-mono overflow-x-auto max-h-96 border border-slate-800">
                        {part.candidate_code?.trim() || "// (未作答)"}
                      </pre>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                          参考最优实现（{report.language.toUpperCase()}）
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

        {/* TAB 3: English Speaking & Reading Diagnostics */}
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
                  工程英语专业术语评估
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {report.english_diagnostics.vocabulary_feedback}
                </p>
              </div>
            </div>

            {/* Speaking Upgrades with TTS Shadowing */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-bold text-base">
                {report.interview_language === "zh"
                  ? "中文思路 → 真实英文 Karat 地道表达对照（Speaking Upgrades）"
                  : "地道工程英语表达升级建议（Speaking Upgrades）"}
              </h3>
              {report.english_diagnostics.speaking_upgrades.length === 0 ? (
                <p className="text-sm text-slate-500">
                  本次未记录到需要重点改写的口语句子。
                </p>
              ) : (
                <div className="space-y-3">
                  {report.english_diagnostics.speaking_upgrades.map((u, idx) => {
                    const spKey = `up-${idx}`;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                      >
                        <div className="text-sm text-slate-500">
                          <span className="font-semibold text-rose-500">
                            你的原话：
                          </span>
                          <span className="italic">&quot;{u.original_quote}&quot;</span>
                        </div>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="text-sm font-medium text-emerald-700 dark:text-emerald-300 flex-1">
                            <span className="font-bold">推荐地道表达：</span>
                            &quot;{u.improved_expression}&quot;
                          </div>
                          <button
                            onClick={() =>
                              handleSpeakSample(spKey, u.improved_expression, "en")
                            }
                            className={`px-3 py-1 rounded-lg text-sm font-semibold flex items-center gap-1 shrink-0 transition ${
                              speakingKey === spKey
                                ? "bg-emerald-600 text-white"
                                : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            <Volume2 className="w-4 h-4" />
                            {speakingKey === spKey ? "停止" : "跟读试听"}
                          </button>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {u.reason}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Reading Comprehension Misses */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-bold text-base flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                全英文长题干审题漏点追踪（Reading Comprehension Misses）
              </h3>
              {report.english_diagnostics.reading_misses.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  太棒了！本次未发现明显的英文题干约束漏读问题。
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

        {/* TAB 4: Interactive AI Debrief Coach */}
        {activeTab === "coach" && (
          <KaratDebriefCoachPanel
            report={report}
            messages={coachMessages}
            onMessagesChange={setCoachMessages}
            pendingPrompt={pendingCoachPrompt}
            onPendingPromptConsumed={() => setPendingCoachPrompt(null)}
          />
        )}

        {/* TAB 5: Full Transcript */}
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
                          : "Candidate (You)"}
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
                          {turn.ai_assist_quality === "correct"
                            ? " · 正确参考"
                            : turn.ai_assist_quality === "partial"
                              ? " · 部分正确"
                              : turn.ai_assist_quality === "wrong"
                                ? " · 错误/卡壳"
                                : ""}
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
      </main>
    </div>
  );
}
