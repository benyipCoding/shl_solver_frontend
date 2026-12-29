"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ClipboardCheck, LoaderCircle, ScanSearch, WandSparkles } from "lucide-react";
import { useFetch } from "@/context/FetchContext";
import type { KaratAdminQuestionSetItem, KaratMaintenanceData, KaratMaintenanceItem } from "@/interfaces/karatAdmin";
import { formatDateTime } from "./format";

const endpoint = "/api/admin/karat/question-sets/maintenance";
const states = {
  pending: "排队中", checking: "检查中", healthy: "已通过", needs_repair: "待修复",
  repairing: "修复中", repaired: "已修复", failed: "修复失败", blocked: "无法检查", skipped: "已跳过",
};
const isCandidate = (item: KaratMaintenanceItem) => ["needs_repair", "failed"].includes(item.state);
const inProgress = (item: KaratMaintenanceItem) => ["pending", "checking", "repairing"].includes(item.state);
const secondary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800";
const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50";

export default function KaratBankMaintenance({
  bank, onRefresh, domains,
}: {
  bank: KaratAdminQuestionSetItem[] | null;
  onRefresh: () => Promise<void>;
  domains: Record<string, string>;
}) {
  const { customFetch } = useFetch();
  const [data, setData] = useState<KaratMaintenanceData | null>(null);
  const [model, setModel] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const syncedTask = useRef("");
  const task = data?.task;
  const running = task?.status === "PENDING" || task?.status === "PROCESSING";
  const locked = !data || running || posting || confirming;
  const items = task?.items ?? [];
  const candidates = items.filter(isCandidate);
  const current = new Set(task?.selected_ids);
  const total = current.size;
  const done = total - items.filter((i) => current.has(i.id) && inProgress(i)).length;
  const repaired = items.filter((i) => i.state === "repaired").length;
  const skipped = items.filter((i) => ["blocked", "skipped"].includes(i.state)).length;
  const modelName = (key: string) => data?.models.find((m) => m.key === key)?.name ?? key;

  const request = useCallback(async (init: RequestInit): Promise<KaratMaintenanceData> => {
    const res = await customFetch(endpoint, { cache: "no-store", ...init }, true);
    const payload = await res.json();
    if (!res.ok || (payload.code && payload.code !== 200) || !payload.data?.models) {
      throw new Error(payload.message || payload.error || "暂时无法获取题库维护状态");
    }
    return payload.data;
  }, [customFetch]);

  // Load the shared job on entry. Never resubmit a POST after navigation or network errors.
  useEffect(() => {
    if (data && !running) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await request({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setData(next);
        setModel((key) => next.models.some((m) => m.key === key) ? key : next.default_model);
        setError("");
      } catch {
        if (controller.signal.aborted) return;
        setError("暂时无法同步任务进度，正在重试。");
        timer = setTimeout(poll, 6000);
      }
    };
    timer = setTimeout(poll, running ? 2500 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [data, running, request]);

  // A repair may have committed between the bank and status requests on tab re-entry.
  useEffect(() => {
    if (!bank || !task || running || task.action !== "repair" || syncedTask.current === task.task_id) return;
    const archived = new Set(bank.filter((row) => row.verification_status === "superseded").map((row) => row.id));
    if (task.items.some((item) => item.new_id && !archived.has(item.id))) {
      syncedTask.current = task.task_id;
      void onRefresh();
    }
  }, [bank, task, running, onRefresh]);

  async function start(action: "scan" | "repair") {
    if (posting || running) return;
    setPosting(true);
    setConfirming(false);
    setError("");
    try {
      const body = action === "scan" ? { action } : {
        action, source_task_id: task?.task_id, model_key: model, question_set_ids: selected,
      };
      const next = await request({
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      setData(next);
      setSelected([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "启动任务失败，请刷新进度。");
    } finally {
      setPosting(false);
    }
  }

  return (
    <details className="group rounded-2xl border border-slate-200 bg-white text-sm dark:border-slate-800 dark:bg-slate-900">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <ClipboardCheck size={18} className="text-teal-600 dark:text-teal-400" />
        <span className="font-semibold">AI 题库检查与修复</span>
        <ChevronDown size={16} className="ml-auto transition-transform group-open:rotate-180 sm:order-last sm:ml-0" />
        <span aria-live="polite" className="flex w-full flex-wrap items-center gap-1.5 text-xs text-slate-500 sm:ml-auto sm:w-auto dark:text-slate-400">
          {running ? (
            <><LoaderCircle className="animate-spin" size={14} />{task.action === "scan" ? "检查中" : "修复中"} {done} / {total}</>
          ) : task?.status === "FAILED" ? "任务中断" : task ? (
            <>
              共 {items.length} 套 · 待修复 {candidates.length} 套
              {repaired > 0 && <span className="text-teal-700 dark:text-teal-300">· 已修复 {repaired} 套</span>}
              {skipped > 0 && <span>· 未检查或跳过 {skipped} 套</span>}
            </>
          ) : "手动检查旧版 AI 题组"}
        </span>
      </summary>
      <div className="space-y-4 border-t border-slate-100 p-4 dark:border-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            <p>检查启用和停用的 AI 题组，跳过内置题和归档版本。检查不改题、不调用 AI。</p>
            <p>核对至少 3 道技术问答、3 道从零题和 3 道排错题，并用沙箱验证代码与测试。</p>
          </div>
          <button type="button" className={secondary + " shrink-0"} disabled={locked} onClick={() => void start("scan")}>
            <ScanSearch size={16} />{task ? "重新检查" : "开始检查"}
          </button>
        </div>

        {error && (
          <div role="alert" className="text-rose-600 dark:text-rose-300">
            {error} {data && !running && (
              <button type="button" className="underline" onClick={() => { setData(null); setSelected([]); setConfirming(false); }}>刷新进度</button>
            )}
          </div>
        )}
        {task && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {task.model_key ? "修复 · " + modelName(task.model_key) : "检查"} · {formatDateTime(task.created_at)}
              </span>
              {running ? <span>后台处理中，可离开页面</span> : null}
              {task.status === "COMPLETED" && candidates.length > 0 && (
                <label className="flex min-h-8 cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-4 accent-teal-600" disabled={locked}
                    checked={selected.length === candidates.length}
                    onChange={(e) => setSelected(e.target.checked ? candidates.map((i) => i.id) : [])} />
                  全选可修复题组
                </label>
              )}
            </div>
            {task.error && <p role="alert" className="text-rose-600 dark:text-rose-300">{task.error}</p>}
            {running && <progress aria-label="任务进度" className="block h-1.5 w-full accent-teal-600" max={total || 1} value={done} />}
            {items.length === 0 && !running && <p>暂无需要检查的 AI 题组。</p>}
            <ul className="divide-y divide-slate-100 max-md:max-h-[min(48dvh,26rem)] max-md:overflow-y-auto dark:divide-slate-800">
              {items.map((item) => {
                const selectable = task.status === "COMPLETED" && isCandidate(item);
                const passed = item.state === "healthy" || item.state === "repaired";
                return (
                  <li key={item.id} className="flex items-start gap-2 py-3 first:pt-0 last:pb-0">
                    {selectable && (
                      <label className="flex min-h-10 w-8 shrink-0 cursor-pointer justify-center pt-1">
                        <input type="checkbox" aria-label={"选择题组 #" + item.id}
                          className="size-4 accent-teal-600" disabled={locked} checked={selected.includes(item.id)}
                          onChange={(e) => setSelected(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} />
                      </label>
                    )}
                    <div className={"min-w-0 flex-1 space-y-1 " + (!selectable && candidates.length && task.status === "COMPLETED" ? "ml-10" : "")}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="font-medium">#{item.id} {item.title}</span>
                        <span className={"text-xs font-semibold " + (passed ? "text-teal-700 dark:text-teal-300" : "text-amber-700 dark:text-amber-300")}>
                          {task.status === "FAILED" && inProgress(item) ? "已中断" : states[item.state]}
                          {item.new_id && " → #" + item.new_id}
                        </span>
                      </div>
                      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                        {domains[item.domain] ?? item.domain} · {item.level.toUpperCase()}
                        {item.languages.length > 0 && <> · {item.languages.join(" / ")} · {item.questions} 道问答 · {item.parts} 个编程阶段</>}
                        {item.disabled && " · 已停用"}
                      </p>
                      {item.issues.length > 0 && (
                        <ul className="text-xs leading-5 text-amber-800 dark:text-amber-300">
                          {item.issues.map((issue) => <li key={issue}>{issue}</li>)}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center dark:border-slate-800">
          <label className="flex flex-wrap items-center gap-2 font-medium">
            修复模型
            <select className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800"
              disabled={locked} value={model} onChange={(e) => setModel(e.target.value)}>
              {data?.models.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
          </label>
          {!confirming && (
            <button type="button" className={primary + " sm:ml-auto"}
              disabled={locked || !model || !selected.length} onClick={() => setConfirming(true)}>
              <WandSparkles size={15} />修复所选（{selected.length}）
            </button>
          )}
        </div>
        {confirming && (
          <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
            <p>确认使用 {modelName(model)} 修复 {selected.length} 套题组？每套最多请求模型 2 次，可能产生费用。仅通过校验的新版本会替换旧版，保留原启停状态和历史场次。</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setConfirming(false)}>取消</button>
              <button type="button" className={primary} onClick={() => void start("repair")}>确认修复</button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
