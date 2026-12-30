"use client";

import { useEffect, useState } from "react";
import { Ban, History, LoaderCircle, RefreshCw, X } from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import { formatDateTime } from "@/components/cms/format";
import type { KaratAdminExamBanAuditListResponse } from "@/interfaces/karatAdmin";
import ModalFrame from "./ModalFrame";

const endpoint = "/api/admin/karat/exam-bans";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-3 text-sm font-medium disabled:opacity-40";
const secondaryClass =
  buttonClass +
  " border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";

export default function KaratExamBanAuditDrawer({
  bannedCount,
  refreshKey,
  onManageUser,
}: {
  bannedCount?: number;
  refreshKey: number;
  onManageUser: (userId: number) => void;
}) {
  const { customFetch } = useFetch();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"banned" | "logs">("banned");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<KaratAdminExamBanAuditListResponse | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    const query = new URLSearchParams({
      view,
      page: String(page),
      page_size: "20",
    });
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const res = await customFetch(`${endpoint}?${query}`, { cache: "no-store", signal }, true);
        const payload = await res.json();
        if (signal.aborted) return;
        if (!res.ok || payload?.code !== 200 || !payload.data) {
          setError(payload?.message || payload?.error || "加载禁考与审计列表失败，请重试。");
          return;
        }
        setData(payload.data);
        setError("");
      } catch {
        if (!signal.aborted) setError("加载禁考与审计列表失败，请重试。");
      }
    };
    void load();
    return () => controller.abort();
  }, [customFetch, open, page, refresh, refreshKey, view]);

  const switchView = (nextView: "banned" | "logs", nextPage = 1) => {
    setData(null);
    setError("");
    setView(nextView);
    setPage(nextPage);
    setRefresh((v) => v + 1);
  };

  const activeCount = data?.banned_count ?? bannedCount ?? 0;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          switchView("banned", 1);
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-sm font-semibold whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
      >
        <Ban size={15} className="shrink-0 text-rose-600 dark:text-rose-400" />
        禁考审计
        {activeCount > 0 && (
          <span className="rounded-full bg-rose-100 px-2 text-xs leading-5 tabular-nums text-rose-900 dark:bg-rose-900/50 dark:text-rose-200">
            {activeCount}
          </span>
        )}
      </button>

      <ModalFrame
        open={open}
        label="考生禁考管理与操作审计"
        onClose={() => setOpen(false)}
        drawer
      >
        <div className="sticky top-0 z-10 space-y-2.5 border-b border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-1">
            <h2 className="mr-auto text-lg font-semibold">考生禁考管理与操作审计</h2>
            <button
              type="button"
              className={buttonClass}
              aria-label="刷新禁考审计列表"
              onClick={() => switchView(view, page)}
            >
              <RefreshCw size={17} />
            </button>
            <button
              type="button"
              className={buttonClass}
              aria-label="关闭禁考审计抽屉"
              onClick={() => setOpen(false)}
            >
              <X size={19} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              aria-pressed={view === "banned"}
              onClick={() => switchView("banned", 1)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
                view === "banned"
                  ? "bg-teal-700 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Ban size={14} />
              当前禁考 ({activeCount})
            </button>
            <button
              type="button"
              aria-pressed={view === "logs"}
              onClick={() => switchView("logs", 1)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
                view === "logs"
                  ? "bg-teal-700 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <History size={14} />
              操作审计流水
            </button>
          </div>

          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            所有禁止或恢复创建新考试的操作均记录执行管理员与时间，方便后续核查追溯。
          </p>
          {error && (
            <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>

        {!data ? (
          !error && (
            <LoaderCircle
              aria-label="正在加载"
              className="mx-auto my-12 animate-spin text-teal-600"
            />
          )
        ) : view === "banned" ? (
          data.banned_users.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              当前没有被禁止创建新考试的考生
              <button
                type="button"
                className="mx-auto mt-3 block text-teal-700 underline dark:text-teal-300"
                onClick={() => switchView("logs", 1)}
              >
                查看历史操作审计流水
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-700">
              {data.banned_users.map((u) => (
                <li key={u.user_id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong>{u.real_name || u.username}</strong>
                        {u.employee_id && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                            {u.employee_id}
                          </span>
                        )}
                        {u.department_name && (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                            {u.department_name}
                          </span>
                        )}
                        <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                          SPM：{u.spm_display_name || "未关联"}
                        </span>
                        <span className="text-xs text-slate-400">#{u.user_id}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {[u.phone, u.real_name && `@${u.username}`, u.email]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onManageUser(u.user_id)}
                      className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                    >
                      管理 / 解除禁考
                    </button>
                  </div>

                  <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                    <div>
                      操作人：<strong>{u.exam_banned_by_name || "管理员"}</strong>
                      {u.exam_banned_at && ` · ${formatDateTime(u.exam_banned_at)}`}
                    </div>
                    {u.exam_ban_reason && (
                      <div className="mt-0.5">原因：{u.exam_ban_reason}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : data.logs.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            暂无禁考或解禁操作审计记录
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-700">
            {data.logs.map((log) => (
              <li key={log.id} className="space-y-1.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${
                        log.action === "ban"
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {log.action === "ban" ? "禁止创建新考试" : "恢复开考权限"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onManageUser(log.target_user_id)}
                    className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  >
                    查看考生 →
                  </button>
                </div>

                <div className="text-xs text-slate-700 dark:text-slate-200">
                  考生：
                  <strong>{log.target_real_name || log.target_username}</strong>
                  {log.target_employee_id ? ` (${log.target_employee_id})` : ""}
                  {" · "}
                  {[
                    log.target_phone && `手机 ${log.target_phone}`,
                    `SPM：${log.target_spm_display_name || "未关联"}`,
                    `#${log.target_user_id}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300">
                  操作管理员：<strong>{log.operator_display_name}</strong>（
                  {log.operator_role === "superuser" ? "超级管理员" : "Karat 管理员"}）
                </div>

                {log.reason && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    备注：{log.reason}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {data && data.total > data.page_size && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-4 text-sm dark:border-slate-700">
            <button
              type="button"
              className={secondaryClass}
              disabled={page <= 1}
              onClick={() => switchView(view, page - 1)}
            >
              上一页
            </button>
            <span>
              {page} / {Math.ceil(data.total / data.page_size)}
            </span>
            <button
              type="button"
              className={secondaryClass}
              disabled={page * data.page_size >= data.total}
              onClick={() => switchView(view, page + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </ModalFrame>
    </>
  );
}
