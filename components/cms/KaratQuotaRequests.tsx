"use client";

import { useEffect, useState } from "react";
import { Check, Inbox, LoaderCircle, RefreshCw, X } from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import type { KaratQuotaResetList, KaratQuotaResetRequest } from "@/interfaces/karatAdmin";
import ModalFrame from "./ModalFrame";

const endpoint = "/api/admin/karat/quota-reset-requests";
const statuses = {
  pending: "待处理",
  approved: "已同意",
  rejected: "已拒绝",
  expired: "已过期",
  all: "全部记录",
};
type Filter = keyof typeof statuses;
type Decision = Extract<KaratQuotaResetRequest["status"], "approved" | "rejected">;
const time = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const button = "inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-3 text-sm font-medium disabled:opacity-40";
const secondary = button + " border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
const approve = button + " bg-teal-700 text-white hover:bg-teal-800";
const reject = button + " border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-900/20";

export default function KaratQuotaRequests({ refreshKey }: { refreshKey: number }) {
  const { customFetch } = useFetch();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("pending");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<number>();
  const [list, setList] = useState<KaratQuotaResetList>();
  const [choice, setChoice] = useState<{ id: number; decision: Decision }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (saving) return;
    const query = new URLSearchParams({
      status: open ? filter : "pending",
      page: open ? String(page) : "1",
      page_size: open ? "20" : "1",
    });
    const controller = new AbortController();
    const { signal } = controller;
    let fetching = false;
    const load = async () => {
      if (document.hidden || fetching) return;
      fetching = true;
      try {
        const res = await customFetch(`${endpoint}?${query}`, { cache: "no-store", signal }, true);
        const payload = await res.json();
        if (signal.aborted) return;
        if (!res.ok || payload.code !== 200 || !Array.isArray(payload.data?.items)) {
          setError(payload.message || payload.error || "加载申请失败，请刷新重试。");
          return;
        }
        const data: KaratQuotaResetList = payload.data;
        setPending(data.pending_count);
        setError("");
        if (!open) return;
        // The last pending request on this page may just have been reviewed.
        if (page > 1 && !data.items.length) {
          setPage(Math.max(1, Math.ceil(data.total / data.page_size)));
          return;
        }
        setList(data);
      } catch {
        if (!signal.aborted) setError("无法加载申请，请刷新重试。");
      } finally {
        fetching = false;
      }
    };
    void load();
    const timer = window.setInterval(load, 45000);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [customFetch, filter, open, page, refresh, refreshKey, saving]);

  function show(next: Filter, nextPage = 1) {
    setChoice(undefined);
    setNotice("");
    setList(undefined);
    setFilter(next);
    setPage(nextPage);
    setRefresh((v) => v + 1);
  }

  async function review(item: KaratQuotaResetRequest, decision: Decision) {
    if (saving || item.status !== "pending") return;
    setSaving(true);
    try {
      const res = await customFetch(`${endpoint}/${item.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      }, true);
      const payload = await res.json();
      if (!res.ok || payload.code !== 200) {
        setNotice(payload.message || payload.error || "未能处理申请，请查看最新状态。");
      } else {
        setNotice(decision === "approved"
          ? `已重置 ${item.real_name || item.username} 的今日开考额度。`
          : `已拒绝 ${item.real_name || item.username} 的申请。`);
      }
    } catch {
      setNotice("未收到处理结果，请查看最新状态后再试。");
    } finally {
      // Always re-read the authoritative queue, including after conflicts or a lost response.
      setChoice(undefined);
      setList(undefined);
      setSaving(false);
      setRefresh((v) => v + 1);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => { show("pending"); setOpen(true); }}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-sm font-semibold whitespace-nowrap hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
      >
        <Inbox size={16} className="text-teal-700 dark:text-teal-400" />
        额度重置申请
        {pending !== undefined && pending > 0 && (
          <span className="rounded-full bg-amber-100 px-2 text-xs leading-5 tabular-nums text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
            {pending}<span className="sr-only"> 条待处理</span>
          </span>
        )}
      </button>
      <ModalFrame open={open} label="开考额度重置申请" onClose={() => setOpen(false)} busy={saving} drawer>
        <div className="sticky top-0 z-10 space-y-2 border-b border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-1">
            <h2 className="mr-auto text-lg font-semibold">开考额度重置申请</h2>
            <button type="button" className={button} disabled={saving} aria-label="刷新申请" onClick={() => show(filter, page)}>
              <RefreshCw size={17} />
            </button>
            <button type="button" className={button} disabled={saving} aria-label="关闭申请列表" onClick={() => setOpen(false)}>
              <X size={19} />
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium text-teal-700 dark:text-teal-300">待处理 {pending ?? "—"} 条</span>
            <select
              aria-label="申请状态" disabled={saving} value={filter}
              onChange={(event) => show(event.target.value as Filter)}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800"
            >
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            仅可审批当天申请。未处理的申请在北京时间次日 00:00 过期。
          </div>
          {notice && <div role="status" className="rounded-xl bg-slate-100 p-2 text-sm dark:bg-slate-800">{notice}</div>}
          {error && <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</div>}
        </div>
        {!list ? (
          !error && <LoaderCircle aria-label="正在加载" className="mx-auto my-12 animate-spin text-teal-600" />
        ) : !list.items.length ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            {filter === "pending" ? "暂无待处理申请" : "暂无相关记录"}
            {filter !== "all" && (
              <button type="button" className="mx-auto mt-3 block text-teal-700 underline dark:text-teal-300" onClick={() => show("all")}>
                查看全部记录
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-700">
              {list.items.map((item) => (
                <li key={item.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong>{item.real_name || item.username}</strong>
                        {item.employee_id && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.employee_id}
                          </span>
                        )}
                        {item.department_name && (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-sm font-medium text-indigo-700 dark:text-indigo-300">
                            {item.department_name}
                          </span>
                        )}
                        {item.spm_display_name && (
                          <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-sm font-medium text-teal-700 dark:text-teal-300">
                            SPM: {item.spm_display_name}
                          </span>
                        )}
                        <span className="text-sm text-slate-500 dark:text-slate-400">
                          #{item.user_id}
                        </span>
                        {item.is_exam_banned && (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                            已禁考
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-slate-500 dark:text-slate-400">
                        {item.real_name ? `@${item.username} · ` : ""}
                        {item.email}
                      </div>
                    </div>
                    <span className="text-xs font-medium">{statuses[item.status]}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>申请于 {time.format(new Date(item.created_at))}</span>
                    <span>申请时当天已开考 {item.sessions_today} 场</span>
                  </div>
                  {item.reviewed_at && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.reviewer_username || "管理员"} 于 {time.format(new Date(item.reviewed_at))} 处理
                    </div>
                  )}
                  {item.status === "pending" && (choice?.id === item.id ? (
                    <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                      <div>{choice.decision === "approved"
                        ? "同意后，该用户今天还可创建 5 场考试。"
                        : "拒绝后，用户下次打开模拟考页面时将收到通知。"}</div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" className={secondary} disabled={saving} onClick={() => setChoice(undefined)}>取消</button>
                        <button type="button" className={choice.decision === "approved" ? approve : reject}
                          disabled={saving || !!error} onClick={() => void review(item, choice.decision)}>
                          {saving && <LoaderCircle size={15} className="animate-spin" />}
                          {choice.decision === "approved" ? "确认重置" : "确认拒绝"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end gap-2">
                      <button type="button" className={reject} disabled={saving || !!error} onClick={() => setChoice({ id: item.id, decision: "rejected" })}>
                        <X size={15} />拒绝
                      </button>
                      <button type="button" className={approve} disabled={saving || !!error} onClick={() => setChoice({ id: item.id, decision: "approved" })}>
                        <Check size={15} />同意重置
                      </button>
                    </div>
                  ))}
                </li>
              ))}
            </ul>
            {list.total > list.page_size && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-4 text-sm dark:border-slate-700">
                <button type="button" className={secondary} disabled={saving || page <= 1} onClick={() => show(filter, page - 1)}>上一页</button>
                {page} / {Math.ceil(list.total / list.page_size)}
                <button type="button" className={secondary} disabled={saving || page * list.page_size >= list.total} onClick={() => show(filter, page + 1)}>下一页</button>
              </div>
            )}
          </>
        )}
      </ModalFrame>
    </>
  );
}
