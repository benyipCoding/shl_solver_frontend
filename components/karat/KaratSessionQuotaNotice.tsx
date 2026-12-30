import { Ban, Clock, Hourglass, Loader2, RotateCcw } from "lucide-react";
import type { KaratDailySessionQuota } from "@/interfaces/karat";

export default function KaratSessionQuotaNotice({
  quota, requesting, requestReset,
}: {
  quota?: KaratDailySessionQuota;
  requesting: boolean;
  requestReset: () => Promise<void>;
}) {
  if (!quota) return null;
  if (quota.is_exam_banned) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-sm leading-5 text-rose-800 dark:text-rose-200">
        <div role="status" className="flex min-w-0 flex-1 items-start gap-2">
          <Ban className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex flex-wrap gap-x-2 gap-y-1">
            <strong>当前账号已暂停创建新考试</strong>
            <span>正在进行的考试与已完成场次的复盘报告不受影响；如有疑问请联系对接您的 SPM 或管理员。</span>
          </div>
        </div>
      </div>
    );
  }
  const exhausted = quota.remaining === 0;
  const pending = quota.latest_request?.status === "pending";
  const timezone = quota.timezone === "Asia/Shanghai" ? "北京时间" : quota.timezone;
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-sm leading-5 ${
        exhausted
          ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
          : "bg-indigo-500/5 text-indigo-800 dark:text-indigo-200"
      }`}
    >
      <div role="status" className="flex min-w-0 flex-1 items-start gap-2 max-sm:basis-full">
        {pending ? <Hourglass className="mt-0.5 size-4 shrink-0" /> : <Clock className="mt-0.5 size-4 shrink-0" />}
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          <strong>
            {exhausted ? `今天的 ${quota.limit} 次开考机会已用完` : `今日剩余 ${quota.remaining} / ${quota.limit} 次开考机会`}
          </strong>
          <span>
            {pending ? "重置申请已提交，等待管理员审核。" : exhausted ? "可继续未完成的考试。" : "重考也计入次数。"}
            每天{timezone} 00:00 重置。
          </span>
        </div>
      </div>
      {exhausted && !pending && (
        <button
          type="button"
          disabled={requesting}
          onClick={() => void requestReset()}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-800 px-3 font-semibold text-white transition hover:bg-amber-900 disabled:cursor-wait disabled:opacity-60 max-sm:w-full dark:bg-amber-300 dark:text-amber-950 dark:hover:bg-amber-200"
        >
          {requesting ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
          {requesting ? "提交中" : "申请重置"}
        </button>
      )}
    </div>
  );
}
