"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Code2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Gauge,
  Link2Off,
  LoaderCircle,
  MessageSquareText,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  UserCog,
  X,
  XCircle,
} from "lucide-react";

import type { KaratAdminLearnerIdentity, KaratAdminSessionDetail } from "@/interfaces/karatAdmin";
import { formatDateTime, formatNumber } from "@/components/cms/format";

interface Props {
  loading: boolean;
  detail: KaratAdminSessionDetail | null;
  error: string | null;
  onClose: () => void;
  onEnableOrCopyShare?: (sessionUid: string, existingToken?: string | null) => Promise<void> | void;
  onRevokeShare?: (sessionUid: string) => Promise<void> | void;
  onExportReport?: (
    sessionUid: string,
    format: "pdf" | "md",
    candidate: KaratAdminLearnerIdentity
  ) => Promise<void> | void;
  onEditProfile?: (userId: number) => void;
  onManageBan?: (userId: number) => void;
  currentAdminId?: number;
  shareBusyUid?: string | null;
  exportBusyUid?: string | null;
}

const DIM_LABELS: Record<string, string> = {
  problem_solving: "Problem Solving",
  working_code: "Working Code",
  complexity_analysis: "Discussion & Trade-offs",
  autonomy_pacing: "Autonomy & Pacing",
  english_communication: "Communication",
};

function fmtClock(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function aiQualityLabel(q?: string | null): string {
  if (q === "correct") return "正确参考";
  if (q === "partial") return "部分正确";
  if (q === "wrong") return "错误/卡壳";
  return "";
}

function aiTurnSourceLabel(src?: string | null): string {
  if (src === "post_assist_turn") return "AI生成后改写/口述";
  if (src === "matched_text") return "匹配AI生成文本";
  if (src === "unconsumed_peek") return "仅查看未原样发送";
  return "";
}

function aiCodeSourceLabel(triggerType: string, src?: string | null): string {
  if (triggerType === "ai_assist" || src === "ai_generated") return "AI原始生成代码";
  if (src === "part_tainted") return "AI辅助后运行/提交（本Part已调用AI）";
  if (src === "matched_code") return "匹配AI生成代码";
  return "AI生成代码";
}

function integrityVisual(level?: string | null) {
  if (level === "low") {
    return {
      short: "含金量参考：低（重度外部/AI辅助）",
      badge: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
      card: "border-rose-500/40 bg-rose-500/5",
    };
  }
  if (level === "medium") {
    return {
      short: "含金量参考：中（存在切屏/辅助信号）",
      badge: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
      card: "border-amber-500/40 bg-amber-500/5",
    };
  }
  return {
    short: "含金量参考：高（独立专注完成）",
    badge: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    card: "border-emerald-500/30 bg-emerald-500/5",
  };
}

function integrityEventMeta(eventType: string) {
  switch (eventType) {
    case "window_away":
      return {
        label: "切屏 / 离开窗口",
        cls: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
        cardCls: "border-amber-500/35 bg-amber-50/40 dark:bg-amber-950/15",
      };
    case "external_paste":
      return {
        label: "外部粘贴",
        cls: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
        cardCls: "border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/15",
      };
    case "code_burst":
      return {
        label: "代码异常突增",
        cls: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
        cardCls: "border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/15",
      };
    case "prompt_copy":
      return {
        label: "复制题干",
        cls: "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
        cardCls: "border-sky-500/30 bg-sky-50/40 dark:bg-sky-950/15",
      };
    case "ai_assist_code":
      return {
        label: "内置 AI 生成代码",
        cls: "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300",
        cardCls: "border-violet-500/35 bg-violet-50/40 dark:bg-violet-950/15",
      };
    default:
      return {
        label: "内置 AI 代答",
        cls: "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300",
        cardCls: "border-violet-500/35 bg-violet-50/40 dark:bg-violet-950/15",
      };
  }
}

function tierBadge(rec?: string | null): string {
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
      return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700";
  }
}

export default function KaratSessionInspectorDrawer({
  loading,
  detail,
  error,
  onClose,
  onEnableOrCopyShare,
  onRevokeShare,
  onExportReport,
  onEditProfile,
  onManageBan,
  currentAdminId,
  shareBusyUid,
  exportBusyUid,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<
    "overview" | "integrity" | "transcript" | "code" | "coach" | "debrief"
  >("overview");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  useEffect(() => {
    const el = dialogRef.current;
    const prevOverflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const s = detail?.session;
  const ev = detail?.evaluation;
  const coachMessages = ev?.debrief_chat || [];
  const integrityEvents = detail?.integrity_events || [];
  const suspiciousChains = detail?.suspicious_chains || [];
  const integVis = integrityVisual(s?.integrity_level);
  const tabs = [
    { id: "overview", label: "概览与评分", icon: Gauge },
    {
      id: "integrity",
      label: `专注度与诚信审计 (${integrityEvents.length})`,
      icon: ShieldCheck,
    },
    {
      id: "transcript",
      label: `对话回放 (${detail?.transcript.length ?? 0})`,
      icon: MessageSquareText,
    },
    {
      id: "code",
      label: `代码与沙箱 (${detail?.code_snapshots.length ?? 0})`,
      icon: Code2,
    },
    {
      id: "coach",
      label: `私教追问 (${Math.ceil(coachMessages.length / 2)})`,
      icon: Bot,
    },
    { id: "debrief", label: "复盘报告摘要", icon: Sparkles },
  ] as const;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Karat 场次全景回放"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-4xl overflow-hidden bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 dark:bg-slate-900 dark:text-slate-100"
    >
      <div
        ref={contentRef}
        className="h-full overflow-y-auto overscroll-contain [overflow-wrap:anywhere] md:flex md:flex-col md:overflow-hidden"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white p-3 md:hidden dark:border-slate-800 dark:bg-slate-900">
          {detail ? (
            <select
              aria-label="场次回放内容"
              value={tab}
              onChange={(event) => setTab(event.target.value as typeof tab)}
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              {tabs.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          ) : <span>场次全景还原</span>}
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 dark:border-slate-700"
          >
            <X size={18} />
          </button>
        </div>
        {/* On phones the details scroll with the overview, below the section picker. */}
        <div className={`${tab === "overview" ? "flex" : "hidden"} shrink-0 items-start justify-between gap-4 border-b border-slate-200 p-4 md:flex md:max-h-[40dvh] md:overflow-y-auto md:px-6 dark:border-slate-800`}>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-sm font-semibold text-teal-700 dark:text-teal-300">
                场次全景还原
              </span>
              {s?.karat_recommendation && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-sm font-semibold ${tierBadge(
                    s.karat_recommendation
                  )}`}
                >
                  {s.karat_recommendation}
                </span>
              )}
              {s && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-semibold ${integVis.badge}`}
                >
                  <ShieldCheck size={14} />
                  {integVis.short}
                </span>
              )}
              {s?.friction_flags.map((flag) => {
                const isAiAudit = flag === "含AI辅助作答";
                return (
                  <span
                    key={flag}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium ${
                      isAiAudit
                        ? "border border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {isAiAudit && <Bot size={14} />}
                    {isAiAudit && (s.ai_assist_count ?? 0) > 0
                      ? `AI辅助 ×${s.ai_assist_count}`
                      : flag}
                  </span>
                );
              })}
            </div>
            <h3 className="text-lg font-bold md:truncate">
              {s
                ? `${s.real_name || s.username}${
                    s.employee_id ? ` (${s.employee_id})` : ""
                  } · ${s.question_title}`
                : "加载场次详情..."}
            </h3>
            {s && (
              <div className="space-y-1 text-sm text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  {s.department_name && (
                    <span className="rounded bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                      {s.department_name}
                    </span>
                  )}
                  <span className="rounded bg-teal-500/15 px-2 py-0.5 font-medium text-teal-700 dark:text-teal-300">
                    SPM：{s.spm_display_name || "未关联"}
                  </span>
                  {s.phone && (
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      手机：{s.phone}
                    </span>
                  )}
                  {onEditProfile && (
                    <button
                      type="button"
                      onClick={() => onEditProfile(s.user_id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/10 px-2.5 py-0.5 text-sm font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                    >
                      <UserCog size={14} />
                      编辑考生资料
                    </button>
                  )}
                  {onManageBan && s.user_id !== currentAdminId && (
                    <button
                      type="button"
                      onClick={() => onManageBan(s.user_id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-sm font-semibold transition ${
                        s.is_exam_banned
                          ? "border-rose-500/45 bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                          : "border-slate-300 bg-slate-100/80 text-slate-700 hover:border-rose-500 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-rose-300"
                      }`}
                    >
                      <Ban size={14} />
                      {s.is_exam_banned ? "已禁考（查看审计/解禁）" : "禁止创建新考试"}
                    </button>
                  )}
                </div>
                {s.is_exam_banned && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    当前账号已禁考 · 操作人：{s.exam_banned_by_name || "管理员"}
                    {s.exam_ban_reason ? ` · 原因：${s.exam_ban_reason}` : ""}
                  </p>
                )}
                <p>
                  {s.real_name ? `@${s.username} · ` : ""}
                  {s.email} · {s.domain.toUpperCase()} / {s.level.toUpperCase()}{" "}
                  / {s.language.toUpperCase()} ·{" "}
                  {s.interview_language === "zh" ? "全中文模拟" : "全英文模拟"}{" "}
                  · {s.mode === "exam" ? "全真无字幕" : "训练模式"} ·{" "}
                  {s.coding_style === "debug_modify"
                    ? "已有代码排错改造"
                    : "从零实现"}{" "}
                  · UID:{" "}
                  <span className="font-mono">{s.session_uid.slice(0, 8)}</span>
                </p>
              </div>
            )}
            {s && ev && (
              <div className="flex flex-wrap items-center gap-2 pt-2 max-md:[&>*]:min-h-11">
                {onEnableOrCopyShare && (
                  <button
                    type="button"
                    disabled={shareBusyUid === s.session_uid}
                    onClick={async () => {
                      await onEnableOrCopyShare(s.session_uid, s.share_token);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition disabled:opacity-50 ${
                      s.is_shared
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        : "border-indigo-500/40 bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                    }`}
                  >
                    {shareBusyUid === s.session_uid ? (
                      <LoaderCircle size={14} className="animate-spin" />
                    ) : copiedLink ? (
                      <Check size={14} />
                    ) : s.is_shared ? (
                      <Copy size={14} />
                    ) : (
                      <Share2 size={14} />
                    )}
                    {s.is_shared
                      ? copiedLink
                        ? "已复制分享链接"
                        : "复制只读分享链接"
                      : "开启并复制分享链接"}
                  </button>
                )}
                {s.is_shared && s.share_token && (
                  <>
                    <a
                      href={`/karat/shared/${s.share_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ExternalLink size={14} />
                      预览分享页
                    </a>
                    {onRevokeShare && (
                      <button
                        type="button"
                        disabled={shareBusyUid === s.session_uid}
                        onClick={() => void onRevokeShare(s.session_uid)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                      >
                        <Link2Off size={14} />
                        关闭分享
                      </button>
                    )}
                  </>
                )}
                {onExportReport && (
                  <>
                    <button
                      type="button"
                      disabled={exportBusyUid === s.session_uid}
                      onClick={() =>
                        void onExportReport(s.session_uid, "pdf", s)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {exportBusyUid === s.session_uid ? (
                        <LoaderCircle size={14} className="animate-spin" />
                      ) : (
                        <Printer size={14} />
                      )}
                      导出 PDF
                    </button>
                    <button
                      type="button"
                      disabled={exportBusyUid === s.session_uid}
                      onClick={() =>
                        void onExportReport(s.session_uid, "md", s)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Download size={14} />
                      导出 MD
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 md:inline-flex dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sub Tabs */}
        {!loading && detail && (
          <div className="hidden shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/80 px-6 md:flex dark:border-slate-800 dark:bg-slate-950/40">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={tab === item.id}
                className={`flex items-center gap-1.5 border-b-2 px-3.5 py-3 text-sm font-medium transition ${
                  tab === item.id
                    ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <item.icon size={15} />
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Drawer Body */}
        <div key={tab} className="p-3 md:flex-1 md:overflow-y-auto md:p-6">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-3 text-sm text-slate-500">
              <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
              正在拉取完整对话、代码快照与评估报告...
            </div>
          ) : error || !detail || !s ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-500/10 dark:text-rose-300">
              {error || "未能加载该场次详情。"}
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {tab === "overview" && (
                <div className="space-y-5">
                  {/* Unified Score Confidence & Passive Integrity Audit Card */}
                  <div className={`rounded-xl border p-4 space-y-3 text-sm ${integVis.card}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold">
                        <ShieldCheck className="h-5 w-5 shrink-0" />
                        <span>分数含金量与行为审计：{s.integrity_label || integVis.short}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab("integrity")}
                        className="rounded-lg border border-slate-300/80 bg-white/80 px-2.5 py-1 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-900"
                      >
                        查看完整行为时间轴 ({integrityEvents.length}) →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-1 text-slate-500">
                          <ExternalLink size={14} /> 切屏 / 失焦
                        </div>
                        <div className="mt-1 font-mono font-bold">
                          {s.away_count ?? 0} 次 · {s.away_total_seconds ?? 0}s
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-1 text-slate-500">
                          <ClipboardPaste size={14} /> 外部粘贴
                        </div>
                        <div className="mt-1 font-mono font-bold">
                          {s.external_paste_count ?? 0} 次
                          {(s.external_paste_max_chars ?? 0) > 0
                            ? `（最大 ${s.external_paste_max_chars} 字）`
                            : ""}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-1 text-slate-500">
                          <ClipboardCopy size={14} /> 复制题干
                        </div>
                        <div className="mt-1 font-mono font-bold">
                          {s.prompt_copy_count ?? 0} 次
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                        <div className="flex items-center gap-1 text-slate-500">
                          <Bot size={14} /> 内置 AI 辅助
                        </div>
                        <div className="mt-1 font-mono font-bold">
                          {s.ai_assist_count ?? 0} 次（答 {s.ai_assist_answer_count ?? 0} · 码{" "}
                          {s.ai_assist_code_count ?? 0}）
                        </div>
                      </div>
                    </div>
                    {suspiciousChains.length > 0 && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 space-y-1 text-rose-800 dark:text-rose-200">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertTriangle size={15} />
                          检测到 {suspiciousChains.length} 条高相关性外部参考行为链路：
                        </div>
                        {suspiciousChains.map((c, idx) => (
                          <div key={idx} className="font-mono text-sm">
                            • {c}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {(s.ai_assist_count ?? 0) > 0 && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
                      <Bot className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
                      <div className="flex-1 space-y-2">
                        <p className="font-bold">
                          AI 辅助答题审计标记：本场共触发 AI 辅助{" "}
                          {s.ai_assist_count} 次（对话代答 ×
                          {s.ai_assist_answer_count ?? 0} · 代码生成 ×
                          {s.ai_assist_code_count ?? 0}）
                          {(s.ai_assisted_parts?.length ?? 0) > 0 &&
                            ` · 涉及编程题：${s.ai_assisted_parts!
                              .map((p) => `Part ${p}`)
                              .join("、")}`}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setTab("transcript")}
                            className="rounded-lg border border-amber-500/40 bg-white/80 px-2.5 py-1 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:bg-slate-900/70 dark:text-amber-200 dark:hover:bg-amber-950/60"
                          >
                            核查对话 AI 标记 →
                          </button>
                          {(s.ai_assist_code_count ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setTab("code")}
                              className="rounded-lg border border-amber-500/40 bg-white/80 px-2.5 py-1 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:bg-slate-900/70 dark:text-amber-200 dark:hover:bg-amber-950/60"
                            >
                              核查代码 AI 快照 →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {s.eval_task_error && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-semibold">
                          考后评估任务报错（状态：{s.eval_task_status}）
                        </p>
                        <p className="mt-1 font-mono">{s.eval_task_error}</p>
                      </div>
                    </div>
                  )}

                  {/* Quick Stat Grid */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-sm text-slate-500">综合得分</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-teal-700 dark:text-teal-300">
                        {s.overall_score != null ? `${s.overall_score}` : "—"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-sm text-slate-500">进度 / 阶段</p>
                      <p className="mt-1 text-base font-bold">
                        {s.phase} · P{s.unlocked_part}
                      </p>
                    </div>
                    <div
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                      title={
                        s.latency_is_legacy
                          ? "历史旧口径：统计了 STT 转写 + AI 多句全量 TTS 合成完的整轮总耗时"
                          : "AI 首句语音/字幕首响延迟（TTFA，用户说完后听到 AI 开口第一句的等待时间）"
                      }
                    >
                      <p className="text-sm text-slate-500">
                        {s.latency_is_legacy ? "整轮耗时 (旧口径)" : "AI 首响延迟"}
                      </p>
                      <p
                        className={`mt-1 text-base font-bold tabular-nums ${
                          (s.avg_latency_ms || 0) >=
                          (s.latency_is_legacy ? 15000 : 5000)
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {s.avg_latency_ms != null
                          ? `均 ${s.avg_latency_ms}ms`
                          : "—"}
                      </p>
                      {s.max_latency_ms != null && (
                        <p className="text-sm text-slate-400">
                          峰值 {s.max_latency_ms}ms
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-sm text-slate-500">Token / 互动</p>
                      <p className="mt-1 text-base font-bold tabular-nums">
                        {formatNumber(s.total_tokens)}
                      </p>
                      <p className="text-sm text-slate-400">
                        {s.turn_count} 轮 · Hint ×{s.hint_count}
                      </p>
                    </div>
                  </div>

                  {/* Redo Lift Banner */}
                  {detail.parent_comparison && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/5 px-4 py-3 text-sm">
                      <TrendingUp className="h-4 w-4 text-violet-500" />
                      <span className="font-semibold">Redo 重考对比：</span>
                      <span>
                        前次 {detail.parent_comparison.parent_recommendation}（
                        {detail.parent_comparison.parent_overall_score} 分）→ 本次{" "}
                        {s.karat_recommendation}（{s.overall_score} 分）
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-bold ${
                          detail.parent_comparison.score_delta >= 0
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {detail.parent_comparison.score_delta >= 0 ? "+" : ""}
                        {detail.parent_comparison.score_delta} 分
                      </span>
                    </div>
                  )}

                  {/* Meta Details */}
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 text-sm sm:grid-cols-2 dark:border-slate-800">
                    <div>
                      <span className="text-slate-500">创建时间：</span>
                      <span className="font-medium">
                        {formatDateTime(s.created_at)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">实际用时：</span>
                      <span className="font-mono font-medium">
                        {fmtClock(s.duration_used_seconds)} /{" "}
                        {Math.round(detail.duration_seconds / 60)}m
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Cpu size={14} className="text-slate-400" />
                      <span className="text-slate-500">面试官模型：</span>
                      <span className="font-mono">
                        {s.interviewer_model_key}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Sparkles size={14} className="text-slate-400" />
                      <span className="text-slate-500">评级/私教模型：</span>
                      <span className="font-mono">{s.evaluator_model_key}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">语音设置：</span>
                      <span>
                        口音 {detail.accent.toUpperCase()} · 语速{" "}
                        {detail.speech_rate}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">沙箱执行次数：</span>
                      <span className="font-semibold">
                        {s.code_run_count} 次（私教追问 {s.debrief_question_count}{" "}
                        次）
                      </span>
                    </div>
                  </div>

                  {/* 5-Axis Evaluation & Summary */}
                  {ev ? (
                    <div className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <h4 className="font-semibold">五维评分 & 考官总评</h4>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        {Object.entries(DIM_LABELS).map(([k, label]) => {
                          const val = Number(ev.dimension_scores?.[k] ?? 0);
                          return (
                            <div
                              key={k}
                              className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/60"
                            >
                              <p className="truncate text-sm text-slate-500">
                                {label}
                              </p>
                              <p className="mt-1 font-mono text-lg font-bold">
                                {val.toFixed(1)}
                              </p>
                              <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-teal-600"
                                  style={{
                                    width: `${Math.min(100, (val / 4) * 100)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {ev.executive_summary && (
                        <p className="rounded-lg bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
                          {ev.executive_summary}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800">
                      该场次尚未生成评估报告（当前阶段：{s.phase}）。可切换「对话回放」或「代码与沙箱」排查用户在哪里卡住。
                    </div>
                  )}
                </div>
              )}

              {/* TAB: INTEGRITY & FOCUS TELEMETRY AUDIT */}
              {tab === "integrity" && (
                <div className="space-y-5">
                  <div className={`rounded-xl border p-4 space-y-3 text-sm ${integVis.card}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-2">
                        <ShieldCheck size={17} />
                        {s.integrity_label || integVis.short}
                      </span>
                      <span className="text-slate-500">
                        仅作为评估分数真实含金量的客观参考依据
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 bg-white/85 p-3 dark:border-slate-800 dark:bg-slate-900/80">
                        <p className="text-slate-500">切屏 / 失焦</p>
                        <p className="mt-1 font-mono text-base font-bold">
                          {s.away_count ?? 0} 次
                        </p>
                        <p className="text-slate-400">
                          累计 {s.away_total_seconds ?? 0}s · 最长{" "}
                          {s.away_max_seconds ?? 0}s
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white/85 p-3 dark:border-slate-800 dark:bg-slate-900/80">
                        <p className="text-slate-500">外部粘贴 / 突增</p>
                        <p className="mt-1 font-mono text-base font-bold">
                          {s.external_paste_count ?? 0} 次
                        </p>
                        <p className="text-slate-400">
                          单次最大 {s.external_paste_max_chars ?? 0} 字符
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white/85 p-3 dark:border-slate-800 dark:bg-slate-900/80">
                        <p className="text-slate-500">长段复制题干</p>
                        <p className="mt-1 font-mono text-base font-bold">
                          {s.prompt_copy_count ?? 0} 次
                        </p>
                        <p className="text-slate-400">≥80 字符触发记录</p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white/85 p-3 dark:border-slate-800 dark:bg-slate-900/80">
                        <p className="text-slate-500">内置 AI 辅助</p>
                        <p className="mt-1 font-mono text-base font-bold">
                          {s.ai_assist_count ?? 0} 次
                        </p>
                        <p className="text-slate-400">
                          对话 ×{s.ai_assist_answer_count ?? 0} · 代码 ×
                          {s.ai_assist_code_count ?? 0}
                        </p>
                      </div>
                    </div>

                    {suspiciousChains.length > 0 && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 space-y-1.5 text-rose-800 dark:text-rose-200">
                        <p className="font-bold flex items-center gap-1.5">
                          <AlertTriangle size={15} />
                          高相关性组合行为链路（复制题干 / 切屏 / 外部粘贴）
                        </p>
                        {suspiciousChains.map((c, idx) => (
                          <p key={idx} className="font-mono text-sm">
                            {idx + 1}. {c}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Full Chronological Timeline */}
                  <div className="space-y-2.5">
                    <h4 className="font-semibold text-base">
                      完整行为事件时间轴（按考试经过时间排序）
                    </h4>
                    {integrityEvents.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-emerald-500/30 bg-emerald-500/5 p-8 text-center text-sm text-emerald-700 dark:text-emerald-300">
                        本场未检测到任何切屏离开（≥1.5s）、外部粘贴、复制题干或 AI 辅助事件，全程独立专注完成。
                      </div>
                    ) : (
                      integrityEvents.map((iev) => {
                        const meta = integrityEventMeta(iev.event_type);
                        return (
                          <div
                            key={`${iev.seq}-${iev.event_type}`}
                            className={`rounded-xl border p-4 space-y-2 text-sm ${meta.cardCls}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-0.5 font-semibold ${meta.cls}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="rounded bg-slate-200/70 px-2 py-0.5 font-mono dark:bg-slate-800">
                                  {iev.phase}
                                </span>
                                {iev.part_number && (
                                  <span className="rounded bg-teal-500/15 px-2 py-0.5 font-semibold text-teal-700 dark:text-teal-300">
                                    Part {iev.part_number}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-slate-500 flex items-center gap-1">
                                <Clock size={14} />
                                {fmtClock(iev.elapsed_seconds)}
                              </span>
                            </div>
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {iev.summary}
                            </p>
                            {iev.preview && (
                              <pre className="max-h-36 overflow-auto rounded-lg bg-slate-950/90 p-3 font-mono text-sm text-slate-200 whitespace-pre-wrap">
                                {iev.preview}
                              </pre>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: TRANSCRIPT REPLAY */}
              {tab === "transcript" && (
                <div className="space-y-3">
                  {detail.transcript.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      暂无对话记录。
                    </p>
                  ) : (
                    detail.transcript.map((t) => {
                      const slow =
                        t.role === "interviewer" &&
                        t.latency_ms >= (t.latency_is_legacy ? 15000 : 5000);
                      const timingTooltipParts: string[] = [];
                      if (t.role === "interviewer" && t.latency_ms > 0) {
                        if (t.latency_is_legacy) {
                          timingTooltipParts.push(
                            `历史旧口径整轮总耗时: ${t.latency_ms}ms（含 STT + 多句 TTS 全量合成）`
                          );
                        } else {
                          if (t.first_audio_ms) {
                            timingTooltipParts.push(`首句语音(TTFA): ${t.first_audio_ms}ms`);
                          }
                          if (t.first_text_ms) {
                            timingTooltipParts.push(`首句字幕: ${t.first_text_ms}ms`);
                          }
                          if (t.stt_ms && t.stt_ms > 0) {
                            timingTooltipParts.push(`候选人STT转写: ${t.stt_ms}ms`);
                          }
                          if (t.total_stream_ms) {
                            timingTooltipParts.push(`全句流式合成完: ${t.total_stream_ms}ms`);
                          }
                        }
                      }
                      const isAuditPeek = t.role === "ai_assist_audit";
                      const isAiTurn = Boolean(t.ai_assisted) || isAuditPeek;
                      const qLabel = aiQualityLabel(t.ai_assist_quality);
                      const srcLabel = aiTurnSourceLabel(t.ai_assist_source);
                      return (
                        <div
                          key={`${t.seq}-${t.role}`}
                          className={`rounded-xl border p-4 text-sm leading-relaxed ${
                            isAuditPeek
                              ? "ml-6 border-rose-500/45 bg-rose-50/70 dark:bg-rose-950/25"
                              : t.role === "interviewer"
                                ? "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                                : isAiTurn
                                  ? "ml-6 border-amber-500/45 bg-amber-50/60 dark:bg-amber-950/20"
                                  : "ml-6 border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/20"
                          }`}
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                #{t.seq}{" "}
                                {isAuditPeek
                                  ? "AI 辅助审计事件"
                                  : t.role === "interviewer"
                                    ? "AI Interviewer"
                                    : "Candidate"}
                              </span>
                              <span className="rounded bg-slate-200/70 px-2 py-0.5 font-mono text-sm dark:bg-slate-800">
                                {t.phase}
                              </span>
                              {isAiTurn && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                                    isAuditPeek
                                      ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                      : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  }`}
                                >
                                  <Bot size={14} />
                                  {isAuditPeek ? "AI辅助生成（未直接发送）" : "AI辅助作答"}
                                  {qLabel ? ` · ${qLabel}` : ""}
                                  {srcLabel && !isAuditPeek ? `（${srcLabel}）` : ""}
                                </span>
                              )}
                              {t.hint_level > 0 && (
                                <span className="rounded bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  Hint L{t.hint_level}
                                </span>
                              )}
                              {t.ctrl_action && t.ctrl_action !== "NONE" && (
                                <span className="rounded bg-violet-500/15 px-2 py-0.5 font-mono font-semibold text-violet-700 dark:text-violet-300">
                                  CTRL: {t.ctrl_action}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 font-mono">
                              {t.latency_ms > 0 && (
                                <span
                                  title={timingTooltipParts.join(" · ") || undefined}
                                  className={`rounded px-2 py-0.5 ${
                                    slow
                                      ? "bg-rose-500/15 font-bold text-rose-600 dark:text-rose-300"
                                      : "bg-slate-200/60 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {t.latency_is_legacy ? "整轮 " : "首响 "}
                                  {t.latency_ms}ms
                                  {!t.latency_is_legacy && t.first_text_ms
                                    ? ` (字幕 ${t.first_text_ms}ms)`
                                    : ""}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <Clock size={13} />
                                {fmtClock(t.elapsed_seconds)}
                              </span>
                            </div>
                          </div>
                          <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                            {t.text}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 3: CODE & SANDBOX RUNS */}
              {tab === "code" && (
                <div className="space-y-4">
                  {detail.code_snapshots.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      该场次暂无代码快照或沙箱运行记录。
                    </p>
                  ) : (
                    detail.code_snapshots.map((sn) => {
                      const isAiCode =
                        Boolean(sn.ai_assisted) || sn.trigger_type === "ai_assist";
                      const qLabel = aiQualityLabel(sn.ai_assist_quality);
                      return (
                      <div
                        key={sn.id}
                        className={`rounded-xl border p-4 space-y-3 ${
                          isAiCode
                            ? "border-amber-500/45 bg-amber-500/5"
                            : "border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-teal-500/15 px-2 py-0.5 font-bold text-teal-700 dark:text-teal-300">
                              Part {sn.part_number}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono uppercase dark:bg-slate-800">
                              {sn.trigger_type} · {sn.language}
                            </span>
                            {isAiCode && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                <Bot size={14} />
                                {aiCodeSourceLabel(sn.trigger_type, sn.ai_assist_source)}
                                {qLabel ? ` · ${qLabel}` : ""}
                              </span>
                            )}
                            {sn.total_tests > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono font-semibold ${
                                  sn.passed_tests === sn.total_tests
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                }`}
                              >
                                {sn.passed_tests === sn.total_tests ? (
                                  <CheckCircle2 size={14} />
                                ) : (
                                  <XCircle size={14} />
                                )}
                                {sn.passed_tests}/{sn.total_tests} passed
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-slate-500">
                            {fmtClock(sn.elapsed_seconds)} · {sn.runtime_ms}ms
                          </span>
                        </div>

                        <pre className="max-h-64 overflow-x-auto rounded-lg bg-slate-950 p-3.5 font-mono text-sm text-slate-100">
                          {sn.code || "// (empty)"}
                        </pre>

                        {(sn.stdout || sn.stderr) && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {sn.stdout && (
                              <div className="rounded-lg bg-slate-900 p-3 font-mono text-sm text-emerald-300">
                                <div className="mb-1 flex items-center gap-1 text-slate-400">
                                  <Terminal size={13} /> stdout
                                </div>
                                <pre className="max-h-36 overflow-auto whitespace-pre-wrap">
                                  {sn.stdout}
                                </pre>
                              </div>
                            )}
                            {sn.stderr && (
                              <div className="rounded-lg bg-rose-950/60 p-3 font-mono text-sm text-rose-200">
                                <div className="mb-1 text-rose-300">stderr</div>
                                <pre className="max-h-36 overflow-auto whitespace-pre-wrap">
                                  {sn.stderr}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 4: AI DEBRIEF COACH Q&A */}
              {tab === "coach" && (
                <div className="space-y-3">
                  {coachMessages.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      该用户考后暂未向 AI 复盘私教提问。
                    </p>
                  ) : (
                    coachMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl border p-4 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "border-teal-500/30 bg-teal-50/60 dark:bg-teal-950/25"
                            : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between text-sm text-slate-500">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {msg.role === "user"
                              ? `用户追问（${s.username}）`
                              : "AI 复盘私教回复"}
                          </span>
                          {msg.created_at && (
                            <span className="font-mono">
                              {formatDateTime(msg.created_at)}
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                          {msg.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 5: DEBRIEF SUMMARY */}
              {tab === "debrief" && (
                <div className="space-y-5">
                  {!ev ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      暂无评估与复盘报告数据。
                    </p>
                  ) : (
                    <>
                      {ev.debrief?.pacing_diagnosis && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
                          <h4 className="mb-1.5 font-semibold">节奏诊断</h4>
                          <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                            {ev.debrief.pacing_diagnosis}
                          </p>
                        </div>
                      )}

                      {(ev.debrief?.next_attempt_plan?.length ?? 0) > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="font-semibold">
                            Top 提分行动清单
                          </h4>
                          {ev.debrief.next_attempt_plan!.map((p, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-slate-200 p-3.5 text-sm dark:border-slate-800"
                            >
                              <div className="font-semibold">
                                [{p.priority}] {p.category} · {p.title}
                              </div>
                              <p className="mt-1 text-slate-600 dark:text-slate-400">
                                {p.action}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {(ev.english_diagnostics?.reading_misses?.length ?? 0) >
                        0 && (
                        <div className="space-y-2">
                          <h4 className="font-semibold">审题漏点</h4>
                          {ev.english_diagnostics.reading_misses!.map(
                            (m, i) => (
                              <div
                                key={i}
                                className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-sm"
                              >
                                <p className="font-semibold text-amber-700 dark:text-amber-300">
                                  Part {m.part_number} · {m.missed_constraint}
                                </p>
                                <p className="mt-1 text-slate-600 dark:text-slate-400">
                                  {m.impact}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {(ev.part_breakdown?.length ?? 0) > 0 && (
                        <div className="space-y-2">
                          <h4 className="font-semibold">各 Part 通过实况</h4>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {ev.part_breakdown.map((pb) => (
                              <div
                                key={pb.part_number}
                                className="rounded-xl border border-slate-200 p-3.5 text-sm dark:border-slate-800"
                              >
                                <div className="font-semibold">
                                  Part {pb.part_number} · {pb.status}
                                </div>
                                <div className="mt-1 font-mono text-slate-500">
                                  可见 {pb.visible_passed}/{pb.visible_total} ·
                                  隐藏 {pb.hidden_passed}/{pb.hidden_total}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
