"use client";

import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { Ban, CheckCircle2, History, LoaderCircle, ShieldAlert, X } from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import { formatDateTime } from "@/components/cms/format";
import type { KaratAdminUserExamBanDetailResponse } from "@/interfaces/karatAdmin";
import ModalFrame from "./ModalFrame";

interface Props {
  targetUserId: number;
  onClose: () => void;
  onUpdated: (updated: KaratAdminUserExamBanDetailResponse) => void;
}

export default function KaratExamBanModal({
  targetUserId,
  onClose,
  onUpdated,
}: Props) {
  const { customFetch } = useFetch();
  const [data, setData] = useState<KaratAdminUserExamBanDetailResponse | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const endpoint = `/api/admin/karat/users/${targetUserId}/exam-ban`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const res = await customFetch(endpoint, { cache: "no-store", signal }, true);
        const payload = await res.json();
        if (signal.aborted) return;
        if (!res.ok || payload?.code !== 200 || payload.data?.candidate?.user_id !== targetUserId) {
          setError(payload?.message || payload?.error || "无法加载考生开考权限与审计信息。");
          return;
        }
        setData(payload.data);
      } catch {
        if (!signal.aborted) setError("无法加载考生开考权限与审计信息，请重试。");
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, customFetch, endpoint, targetUserId]);

  const candidate = data?.candidate;
  const isBanned = Boolean(candidate?.is_exam_banned);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !candidate) return;
    const nextBanned = !isBanned;
    setSaving(true);
    setError("");
    try {
      const res = await customFetch(
        endpoint,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            banned: nextBanned,
            reason: reason.trim() || null,
          }),
        },
        true
      );
      const payload = await res.json();
      if (!res.ok || payload?.code !== 200 || payload.data?.candidate?.user_id !== targetUserId) {
        setError(payload?.message || payload?.error || "操作失败，请稍后重试。");
        return;
      }
      setData(payload.data);
      setReason("");
      onUpdated(payload.data);
      toast.success(nextBanned ? "已禁止该考生创建新考试" : "已恢复该考生的开考权限");
    } catch {
      setError("请求异常，请稍后重试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame open busy={saving} label="考生开考权限与审计追溯" onClose={onClose}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Ban size={18} className="shrink-0 text-rose-600 dark:text-rose-400" />
            考生开考权限与审计追溯
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            禁止或恢复考生创建新的 Karat 模拟考，正在进行中的考试不受影响。
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="关闭"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X size={18} />
        </button>
      </div>

      {data && candidate ? (
        <div className="space-y-4 p-5 text-sm">
          {/* Candidate Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-base">
                <span>{candidate.real_name || candidate.username}</span>
                {candidate.employee_id && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-700">
                    {candidate.employee_id}
                  </span>
                )}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  #{candidate.user_id}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isBanned
                    ? "border border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {isBanned ? "已禁止创建新考试" : "正常可开考"}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
              <span>手机：{candidate.phone || "未填写"}</span>
              <span>部门：{candidate.department_name || "未填部门"}</span>
              <span>SPM：{candidate.spm_display_name || "未关联"}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {candidate.real_name ? `@${candidate.username} · ` : ""}
                {candidate.email}
              </span>
              <span>
                累计 {candidate.total_sessions} 场
                {candidate.active_sessions > 0 && (
                  <strong className="ml-1.5 text-teal-700 dark:text-teal-300">
                    · 当前 {candidate.active_sessions} 场进行中（不受禁考影响）
                  </strong>
                )}
              </span>
            </div>
          </div>

          {/* Current Ban Details or Policy Explanation */}
          {isBanned ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-50/80 p-3.5 space-y-1 text-rose-950 dark:border-rose-500/35 dark:bg-rose-950/35 dark:text-rose-100">
              <div className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-200">
                <ShieldAlert size={16} className="shrink-0" />
                当前处于禁考状态
              </div>
              <p className="text-xs leading-5">
                操作人：<strong>{candidate.exam_banned_by_name || "管理员"}</strong>
                {candidate.exam_banned_at && ` · 时间：${formatDateTime(candidate.exam_banned_at)}`}
              </p>
              {candidate.exam_ban_reason && (
                <p className="text-xs leading-5">
                  原因备注：{candidate.exam_ban_reason}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/35 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/35 dark:text-amber-100">
              禁止后，该考生无法在配置页创建新模拟考或发起 Redo，也无法申请额度重置；正在进行中的考试与历史复盘报告不受影响。系统会自动记录执行本次操作的管理员身份与时间。
            </div>
          )}

          {/* Toggle Action Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {isBanned ? "解除禁考备注（选填）" : "禁考原因备注（选填）"}
              </span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={255}
                disabled={saving}
                placeholder={
                  isBanned
                    ? "如：已与对应 SPM 核实考生身份，恢复开考"
                    : "如：真实姓名或手机号疑似乱填，非受邀候选人"
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-800"
              />
            </label>

            {error && (
              <p role="alert" className="text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="h-10 rounded-xl border border-slate-200 px-4 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                关闭
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 font-semibold text-white disabled:opacity-50 ${
                  isBanned
                    ? "bg-teal-700 hover:bg-teal-800"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {saving ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : isBanned ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                {isBanned ? "解除禁考（恢复开考）" : "确认禁止创建新考试"}
              </button>
            </div>
          </form>

          {/* Chronological Audit Trail for This Candidate */}
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h4 className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
              <History size={15} className="text-teal-600" />
              操作审计记录（{data.logs.length} 条）
            </h4>
            {data.logs.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                暂无针对该考生的禁考或解禁审计记录
              </p>
            ) : (
              <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {data.logs.map((log) => (
                  <li key={log.id} className="space-y-1 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            log.action === "ban"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {log.action === "ban" ? "禁止创建新考试" : "恢复开考权限"}
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {log.operator_display_name}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {log.operator_role === "superuser" ? "超级管理员" : "Karat 管理员"}
                        </span>
                      </div>
                      <span className="text-slate-400">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                    {log.reason && (
                      <p className="text-slate-600 dark:text-slate-300">
                        备注：{log.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : error ? (
        <div className="space-y-3 p-8 text-center text-sm">
          <p role="alert">{error}</p>
          <button
            type="button"
            className="font-medium text-teal-600"
            onClick={() => {
              setError("");
              setAttempt((v) => v + 1);
            }}
          >
            重新加载
          </button>
        </div>
      ) : (
        <div role="status" className="flex h-52 items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
          正在读取考生权限与审计记录…
        </div>
      )}
    </ModalFrame>
  );
}
