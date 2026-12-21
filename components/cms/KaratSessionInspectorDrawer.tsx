"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Gauge,
  LoaderCircle,
  MessageSquareText,
  Sparkles,
  Terminal,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";

import { KaratAdminSessionDetail } from "@/interfaces/karatAdmin";
import { formatDateTime, formatNumber } from "@/components/cms/format";

interface Props {
  open: boolean;
  loading: boolean;
  detail: KaratAdminSessionDetail | null;
  error: string | null;
  onClose: () => void;
}

const DIM_LABELS: Record<string, string> = {
  problem_solving: "Problem Solving",
  working_code: "Working Code",
  complexity_analysis: "Complexity",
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
  open,
  loading,
  detail,
  error,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<
    "overview" | "transcript" | "code" | "coach" | "debrief"
  >("overview");

  useEffect(() => {
    if (!open) return;
    setTab("overview");
    const el = dialogRef.current;
    const prevOverflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = prevOverflow;
    };
  }, [open, detail?.session.session_uid]);

  if (!open) return null;

  const s = detail?.session;
  const ev = detail?.evaluation;
  const coachMessages = ev?.debrief_chat || [];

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
      <div className="flex h-full flex-col">
        {/* Sticky Drawer Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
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
            <h3 className="truncate text-lg font-bold">
              {s ? `${s.username} · ${s.question_title}` : "加载场次详情..."}
            </h3>
            {s && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {s.email} · {s.domain.toUpperCase()} / {s.level.toUpperCase()} /{" "}
                {s.language.toUpperCase()} ·{" "}
                {s.interview_language === "zh" ? "全中文模拟" : "全英文模拟"} ·{" "}
                {s.mode === "exam" ? "全真无字幕" : "训练模式"} · UID:{" "}
                <span className="font-mono">{s.session_uid.slice(0, 8)}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sub Tabs */}
        {!loading && detail && (
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/80 px-6 dark:border-slate-800 dark:bg-slate-950/40">
            {[
              { id: "overview", label: "概览与评分", icon: Gauge },
              {
                id: "transcript",
                label: `对话回放 (${detail.transcript.length})`,
                icon: MessageSquareText,
              },
              {
                id: "code",
                label: `代码与沙箱 (${detail.code_snapshots.length})`,
                icon: Code2,
              },
              {
                id: "coach",
                label: `私教追问 (${Math.ceil(coachMessages.length / 2)})`,
                icon: Bot,
              },
              { id: "debrief", label: "复盘报告摘要", icon: Sparkles },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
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
        <div className="flex-1 overflow-y-auto p-6">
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
                  {(s.ai_assist_count ?? 0) > 0 && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
                      <Bot className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
                      <div className="space-y-1">
                        <p className="font-bold">
                          AI 辅助答题审计标记：本场共调用 AI 辅助{" "}
                          {s.ai_assist_count} 次（对话代答 ×
                          {s.ai_assist_answer_count ?? 0} · 代码生成 ×
                          {s.ai_assist_code_count ?? 0}）
                        </p>
                        <p className="text-amber-800/90 dark:text-amber-200/85">
                          可切换至「对话回放」与「代码与沙箱」标签页，逐条核查带有「AI辅助作答 / AI生成代码」标记的回答与代码快照。
                        </p>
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
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-sm text-slate-500">AI 响应延迟</p>
                      <p
                        className={`mt-1 text-base font-bold tabular-nums ${
                          (s.avg_latency_ms || 0) >= 5000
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

              {/* TAB 2: TRANSCRIPT REPLAY */}
              {tab === "transcript" && (
                <div className="space-y-3">
                  {detail.transcript.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      暂无对话记录。
                    </p>
                  ) : (
                    detail.transcript.map((t) => {
                      const slow = t.role === "interviewer" && t.latency_ms >= 4000;
                      const isAiTurn = Boolean(t.ai_assisted);
                      const qLabel = aiQualityLabel(t.ai_assist_quality);
                      return (
                        <div
                          key={`${t.seq}-${t.role}`}
                          className={`rounded-xl border p-4 text-sm leading-relaxed ${
                            t.role === "interviewer"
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
                                {t.role === "interviewer"
                                  ? "AI Interviewer"
                                  : "Candidate"}
                              </span>
                              <span className="rounded bg-slate-200/70 px-2 py-0.5 font-mono text-sm dark:bg-slate-800">
                                {t.phase}
                              </span>
                              {isAiTurn && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                  <Bot size={14} />
                                  AI辅助作答{qLabel ? ` · ${qLabel}` : ""}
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

                            <div className="flex items-center gap-2.5 font-mono">
                              {t.latency_ms > 0 && (
                                <span
                                  className={`rounded px-2 py-0.5 ${
                                    slow
                                      ? "bg-rose-500/15 font-bold text-rose-600 dark:text-rose-300"
                                      : "bg-slate-200/60 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {t.latency_ms}ms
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
                                AI生成代码{qLabel ? ` · ${qLabel}` : ""}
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
