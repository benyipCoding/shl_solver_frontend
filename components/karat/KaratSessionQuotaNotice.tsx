import { Clock } from "lucide-react";
import type { KaratDailySessionQuota } from "@/interfaces/karat";

export default function KaratSessionQuotaNotice({ quota }: { quota?: KaratDailySessionQuota }) {
  if (!quota) return null;
  const exhausted = quota.remaining === 0;
  const timezone = quota.timezone === "Asia/Shanghai" ? "北京时间" : quota.timezone;
  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm leading-5 ${
        exhausted
          ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
          : "bg-indigo-500/5 text-indigo-800 dark:text-indigo-200"
      }`}
    >
      <Clock className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        <strong>
          {exhausted ? `今天的 ${quota.limit} 次开考机会已用完` : `今日剩余 ${quota.remaining} / ${quota.limit} 次开考机会`}
        </strong>
        <span>
          {exhausted ? "可继续未完成的考试。" : "重考也计入次数。"}
          每天{timezone} 00:00 重置。
        </span>
      </div>
    </div>
  );
}
