"use client";

import { useState, type ReactNode } from "react";
import {
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  ChevronDown,
  X,
} from "lucide-react";
import { PAGE_SIZE_OPTIONS } from "./config";
import { actionTypeOptions } from "./api";
import { formatActionTypeLabel, formatCreditTypeLabel } from "./format";
import type {
  AdminTabId,
  CreditLogFilters,
  TokenRecordFilters,
  UserFilters,
  WalletFilters,
} from "@/interfaces/cms";

interface AdminToolbarProps {
  activeTab: AdminTabId;
  isRefreshing: boolean;
  pageSize: number;
  usersFilters?: UserFilters;
  walletsFilters?: WalletFilters;
  creditLogFilters?: CreditLogFilters;
  tokenRecordFilters?: TokenRecordFilters;
  onUsersFiltersChange?: (updates: Partial<UserFilters>) => void;
  onWalletFiltersChange?: (updates: Partial<WalletFilters>) => void;
  onCreditLogFiltersChange?: (updates: Partial<CreditLogFilters>) => void;
  onTokenRecordFiltersChange?: (updates: Partial<TokenRecordFilters>) => void;
  onPageSizeChange: (value: number) => void;
  onRefresh: () => void;
  onReset: () => void;
}

const controlClassName =
  "h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const buttonClassName =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
      {label}
      {children}
    </label>
  );
}

interface FilterPill {
  key: string;
  label: string;
  onRemove: () => void;
}

const formatRangeLabel = (prefix: string, min: string, max: string) => {
  if (min && max) return `${prefix}：${min} ~ ${max}`;
  if (min) return `${prefix}：≥ ${min}`;
  return `${prefix}：≤ ${max}`;
};

const formatDateLabel = (prefix: string, startAt: string, endAt: string) => {
  const s = startAt ? startAt.replace("T", " ") : "";
  const e = endAt ? endAt.replace("T", " ") : "";
  if (s && e) return `${prefix}：${s} ~ ${e}`;
  if (s) return `${prefix}：${s} 起`;
  return `${prefix}：至 ${e}`;
};

export default function AdminToolbar({
  activeTab,
  isRefreshing,
  pageSize,
  usersFilters,
  walletsFilters,
  creditLogFilters,
  tokenRecordFilters,
  onUsersFiltersChange,
  onWalletFiltersChange,
  onCreditLogFiltersChange,
  onTokenRecordFiltersChange,
  onPageSizeChange,
  onRefresh,
  onReset,
}: AdminToolbarProps) {
  const [expanded, setExpanded] = useState(false);
  const filters =
    activeTab === "users"
      ? usersFilters
      : activeTab === "wallets"
        ? walletsFilters
        : activeTab === "creditLogs"
          ? creditLogFilters
          : tokenRecordFilters;

  // The shared list keeps all filter fields; count only those used by this view.
  const relevantKeys =
    activeTab === "users"
      ? [
          "isActive",
          "isStaff",
          "isSuperuser",
          "canUseKaratAutopilot",
          "startAt",
          "endAt",
          "minCredits",
          "maxCredits",
        ]
      : activeTab === "wallets"
        ? [
            "onlyWithWallet",
            "hasPaidCredits",
            "minTotalCredits",
            "maxTotalCredits",
          ]
        : activeTab === "creditLogs"
          ? [
              "userId",
              "creditType",
              "actionType",
              "amountDirection",
              "startAt",
              "endAt",
            ]
          : [
              "userId",
              "model",
              "requestPath",
              "ip",
              "minTokens",
              "maxTokens",
              "startAt",
              "endAt",
            ];

  const activeCount = Object.entries(filters ?? {}).filter(
    ([key, value]) =>
      relevantKeys.includes(key) &&
      value !== "all" &&
      value !== "" &&
      value !== false,
  ).length;

  const activePills: FilterPill[] = [];
  if (activeTab === "users" && usersFilters) {
    if (usersFilters.isActive !== "all") {
      activePills.push({
        key: "isActive",
        label: `状态：${usersFilters.isActive === "true" ? "正常" : "禁用"}`,
        onRemove: () => onUsersFiltersChange?.({ isActive: "all" }),
      });
    }
    if (usersFilters.isStaff !== "all") {
      activePills.push({
        key: "isStaff",
        label: `工作人员：${usersFilters.isStaff === "true" ? "仅工作人员" : "排除工作人员"}`,
        onRemove: () => onUsersFiltersChange?.({ isStaff: "all" }),
      });
    }
    if (usersFilters.isSuperuser !== "all") {
      activePills.push({
        key: "isSuperuser",
        label: `超级管理员：${usersFilters.isSuperuser === "true" ? "仅超管" : "排除超管"}`,
        onRemove: () => onUsersFiltersChange?.({ isSuperuser: "all" }),
      });
    }
    if (usersFilters.canUseKaratAutopilot !== "all") {
      activePills.push({
        key: "karatAutopilot",
        label: `Karat 直通车：${usersFilters.canUseKaratAutopilot === "true" ? "已授权" : "未授权"}`,
        onRemove: () => onUsersFiltersChange?.({ canUseKaratAutopilot: "all" }),
      });
    }
    if (usersFilters.minCredits || usersFilters.maxCredits) {
      activePills.push({
        key: "creditsRange",
        label: formatRangeLabel(
          "算力余额",
          usersFilters.minCredits,
          usersFilters.maxCredits,
        ),
        onRemove: () =>
          onUsersFiltersChange?.({ minCredits: "", maxCredits: "" }),
      });
    }
    if (usersFilters.startAt || usersFilters.endAt) {
      activePills.push({
        key: "registeredRange",
        label: formatDateLabel(
          "注册时间",
          usersFilters.startAt,
          usersFilters.endAt,
        ),
        onRemove: () => onUsersFiltersChange?.({ startAt: "", endAt: "" }),
      });
    }
  }

  if (activeTab === "wallets" && walletsFilters) {
    if (walletsFilters.onlyWithWallet) {
      activePills.push({
        key: "onlyWithWallet",
        label: "仅已开通钱包",
        onRemove: () => onWalletFiltersChange?.({ onlyWithWallet: false }),
      });
    }
    if (walletsFilters.hasPaidCredits !== "all") {
      activePills.push({
        key: "hasPaidCredits",
        label: `付费算力：${walletsFilters.hasPaidCredits === "true" ? "有付费算力" : "无付费算力"}`,
        onRemove: () => onWalletFiltersChange?.({ hasPaidCredits: "all" }),
      });
    }
    if (walletsFilters.minTotalCredits || walletsFilters.maxTotalCredits) {
      activePills.push({
        key: "totalCreditsRange",
        label: formatRangeLabel(
          "总余额",
          walletsFilters.minTotalCredits,
          walletsFilters.maxTotalCredits,
        ),
        onRemove: () =>
          onWalletFiltersChange?.({ minTotalCredits: "", maxTotalCredits: "" }),
      });
    }
  }

  if (activeTab === "creditLogs" && creditLogFilters) {
    if (creditLogFilters.userId) {
      activePills.push({
        key: "userId",
        label: `用户 ID：${creditLogFilters.userId}`,
        onRemove: () => onCreditLogFiltersChange?.({ userId: "" }),
      });
    }
    if (creditLogFilters.amountDirection !== "all") {
      activePills.push({
        key: "amountDirection",
        label: `变动方向：${creditLogFilters.amountDirection === "positive" ? "仅增加 (+)" : "仅消耗/扣减 (-)"}`,
        onRemove: () => onCreditLogFiltersChange?.({ amountDirection: "all" }),
      });
    }
    if (creditLogFilters.creditType !== "all") {
      activePills.push({
        key: "creditType",
        label: `算力类型：${formatCreditTypeLabel(creditLogFilters.creditType)}`,
        onRemove: () => onCreditLogFiltersChange?.({ creditType: "all" }),
      });
    }
    if (creditLogFilters.actionType !== "all") {
      activePills.push({
        key: "actionType",
        label: `变动来源：${formatActionTypeLabel(creditLogFilters.actionType)}`,
        onRemove: () => onCreditLogFiltersChange?.({ actionType: "all" }),
      });
    }
    if (creditLogFilters.startAt || creditLogFilters.endAt) {
      activePills.push({
        key: "timeRange",
        label: formatDateLabel(
          "时间",
          creditLogFilters.startAt,
          creditLogFilters.endAt,
        ),
        onRemove: () => onCreditLogFiltersChange?.({ startAt: "", endAt: "" }),
      });
    }
  }

  if (activeTab === "tokenRecords" && tokenRecordFilters) {
    if (tokenRecordFilters.userId) {
      activePills.push({
        key: "userId",
        label: `用户 ID：${tokenRecordFilters.userId}`,
        onRemove: () => onTokenRecordFiltersChange?.({ userId: "" }),
      });
    }
    if (tokenRecordFilters.model) {
      activePills.push({
        key: "model",
        label: `模型：${tokenRecordFilters.model}`,
        onRemove: () => onTokenRecordFiltersChange?.({ model: "" }),
      });
    }
    if (tokenRecordFilters.requestPath) {
      activePills.push({
        key: "requestPath",
        label: `请求路径：${tokenRecordFilters.requestPath}`,
        onRemove: () => onTokenRecordFiltersChange?.({ requestPath: "" }),
      });
    }
    if (tokenRecordFilters.minTokens || tokenRecordFilters.maxTokens) {
      activePills.push({
        key: "tokenRange",
        label: formatRangeLabel(
          "Token 数",
          tokenRecordFilters.minTokens,
          tokenRecordFilters.maxTokens,
        ),
        onRemove: () =>
          onTokenRecordFiltersChange?.({ minTokens: "", maxTokens: "" }),
      });
    }
    if (tokenRecordFilters.ip) {
      activePills.push({
        key: "ip",
        label: `来源 IP：${tokenRecordFilters.ip}`,
        onRemove: () => onTokenRecordFiltersChange?.({ ip: "" }),
      });
    }
    if (tokenRecordFilters.startAt || tokenRecordFilters.endAt) {
      activePills.push({
        key: "timeRange",
        label: formatDateLabel(
          "调用时间",
          tokenRecordFilters.startAt,
          tokenRecordFilters.endAt,
        ),
        onRemove: () =>
          onTokenRecordFiltersChange?.({ startAt: "", endAt: "" }),
      });
    }
  }

  const changeKeyword = (keyword: string) => {
    if (activeTab === "users") onUsersFiltersChange?.({ keyword });
    if (activeTab === "wallets") onWalletFiltersChange?.({ keyword });
    if (activeTab === "creditLogs") onCreditLogFiltersChange?.({ keyword });
    if (activeTab === "tokenRecords") onTokenRecordFiltersChange?.({ keyword });
  };
  const logFilters =
    activeTab === "creditLogs" ? creditLogFilters : tokenRecordFilters;
  const changeDates = (updates: {
    startAt?: string;
    endAt?: string;
    userId?: string;
  }) => {
    if (activeTab === "creditLogs") onCreditLogFiltersChange?.(updates);
    else onTokenRecordFiltersChange?.(updates);
  };

  return (
    <section
      aria-label="搜索和筛选"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative w-full sm:w-auto sm:min-w-60 sm:flex-1">
          <Search
            size={17}
            className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400"
          />
          <input
            aria-label="搜索关键词"
            type="search"
            value={filters?.keyword ?? ""}
            onChange={(event) => changeKeyword(event.target.value)}
            placeholder={
              activeTab === "tokenRecords"
                ? "搜索用户、模型、IP 或路径"
                : "搜索用户名、邮箱或手机号"
            }
            className={`${controlClassName} pl-10`}
          />
        </div>
        <button
          aria-expanded={expanded}
          aria-controls="cms-filters"
          onClick={() => setExpanded(!expanded)}
          className={`${buttonClassName} ${activeCount ? "border-teal-200 text-teal-700 dark:border-teal-700/60 dark:text-teal-300" : ""}`}
        >
          <SlidersHorizontal size={16} />
          筛选
          {activeCount > 0 && (
            <span className="rounded bg-teal-50 px-1.5 text-xs text-teal-700 dark:bg-teal-900 dark:text-teal-200">
              {activeCount}
            </span>
          )}
          <ChevronDown size={14} className={expanded ? "rotate-180" : ""} />
        </button>
        <button
          onClick={onReset}
          aria-label="重置筛选与排序"
          title="重置筛选与排序"
          className={buttonClassName}
        >
          <RotateCcw size={16} />
          <span className="hidden sm:inline">重置</span>
        </button>
        <button
          disabled={isRefreshing}
          onClick={onRefresh}
          className={`${buttonClassName} ml-auto bg-slate-50 dark:bg-slate-800`}
        >
          <RefreshCw size={16} />
          刷新
        </button>
      </div>

      {activePills.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-xs text-slate-400">已生效筛选：</span>
          {activePills.map((pill) => (
            <span
              key={pill.key}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1 text-xs font-medium text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200"
            >
              {pill.label}
              <button
                type="button"
                aria-label={`移除 ${pill.label}`}
                onClick={pill.onRemove}
                className="rounded p-0.5 text-teal-600 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-500/20"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <div
          id="cms-filters"
          className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 xl:grid-cols-4 dark:border-slate-800"
        >
          {activeTab === "users" && (
            <>
              <Field label="账号状态">
                <select
                  className={controlClassName}
                  value={usersFilters?.isActive}
                  onChange={(event) =>
                    onUsersFiltersChange?.({
                      isActive: event.target.value as UserFilters["isActive"],
                    })
                  }
                >
                  <option value="all">全部状态</option>
                  <option value="true">正常</option>
                  <option value="false">禁用</option>
                </select>
              </Field>
              <Field label="员工权限">
                <select
                  className={controlClassName}
                  value={usersFilters?.isStaff}
                  onChange={(event) =>
                    onUsersFiltersChange?.({
                      isStaff: event.target.value as UserFilters["isStaff"],
                    })
                  }
                >
                  <option value="all">全部</option>
                  <option value="true">仅工作人员</option>
                  <option value="false">排除工作人员</option>
                </select>
              </Field>
              <Field label="管理员权限">
                <select
                  className={controlClassName}
                  value={usersFilters?.isSuperuser}
                  onChange={(event) =>
                    onUsersFiltersChange?.({
                      isSuperuser: event.target
                        .value as UserFilters["isSuperuser"],
                    })
                  }
                >
                  <option value="all">全部</option>
                  <option value="true">仅超级管理员</option>
                  <option value="false">排除超级管理员</option>
                </select>
              </Field>
              <Field label="Karat 直通车权限">
                <select
                  className={controlClassName}
                  value={usersFilters?.canUseKaratAutopilot}
                  onChange={(event) =>
                    onUsersFiltersChange?.({
                      canUseKaratAutopilot: event.target
                        .value as UserFilters["canUseKaratAutopilot"],
                    })
                  }
                >
                  <option value="all">全部</option>
                  <option value="true">仅已授权直通车</option>
                  <option value="false">未授权直通车</option>
                </select>
              </Field>
              <Field label="最小算力余额">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={controlClassName}
                  value={usersFilters?.minCredits ?? ""}
                  onChange={(event) =>
                    onUsersFiltersChange?.({ minCredits: event.target.value })
                  }
                  placeholder="不限"
                />
              </Field>
              <Field label="最大算力余额">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={controlClassName}
                  value={usersFilters?.maxCredits ?? ""}
                  onChange={(event) =>
                    onUsersFiltersChange?.({ maxCredits: event.target.value })
                  }
                  placeholder="不限"
                />
              </Field>
              <Field label="注册开始时间">
                <input
                  type="datetime-local"
                  max={usersFilters?.endAt || undefined}
                  className={controlClassName}
                  value={usersFilters?.startAt ?? ""}
                  onChange={(event) =>
                    onUsersFiltersChange?.({ startAt: event.target.value })
                  }
                />
              </Field>
              <Field label="注册结束时间">
                <input
                  type="datetime-local"
                  min={usersFilters?.startAt || undefined}
                  className={controlClassName}
                  value={usersFilters?.endAt ?? ""}
                  onChange={(event) =>
                    onUsersFiltersChange?.({ endAt: event.target.value })
                  }
                />
              </Field>
            </>
          )}
          {activeTab === "wallets" && (
            <>
              <Field label="付费算力">
                <select
                  className={controlClassName}
                  value={walletsFilters?.hasPaidCredits ?? "all"}
                  onChange={(event) =>
                    onWalletFiltersChange?.({
                      hasPaidCredits: event.target
                        .value as WalletFilters["hasPaidCredits"],
                    })
                  }
                >
                  <option value="all">全部用户</option>
                  <option value="true">仅有付费算力</option>
                  <option value="false">无付费算力</option>
                </select>
              </Field>
              <Field label="最小总余额">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={controlClassName}
                  value={walletsFilters?.minTotalCredits ?? ""}
                  onChange={(event) =>
                    onWalletFiltersChange?.({
                      minTotalCredits: event.target.value,
                    })
                  }
                  placeholder="不限"
                />
              </Field>
              <Field label="最大总余额">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={controlClassName}
                  value={walletsFilters?.maxTotalCredits ?? ""}
                  onChange={(event) =>
                    onWalletFiltersChange?.({
                      maxTotalCredits: event.target.value,
                    })
                  }
                  placeholder="不限"
                />
              </Field>
              <label className="flex min-h-11 items-center gap-3 self-end text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-teal-700"
                  checked={walletsFilters?.onlyWithWallet ?? false}
                  onChange={(event) =>
                    onWalletFiltersChange?.({
                      onlyWithWallet: event.target.checked,
                    })
                  }
                />
                仅显示已开通钱包
              </label>
            </>
          )}
          {(activeTab === "creditLogs" || activeTab === "tokenRecords") && (
            <>
              <Field label="用户 ID">
                <input
                  type="number"
                  min={1}
                  step={1}
                  className={controlClassName}
                  value={logFilters?.userId ?? ""}
                  onChange={(event) =>
                    changeDates({ userId: event.target.value })
                  }
                  placeholder="全部用户"
                />
              </Field>
              {activeTab === "creditLogs" ? (
                <>
                  <Field label="变动方向">
                    <select
                      className={controlClassName}
                      value={creditLogFilters?.amountDirection ?? "all"}
                      onChange={(event) =>
                        onCreditLogFiltersChange?.({
                          amountDirection: event.target
                            .value as CreditLogFilters["amountDirection"],
                        })
                      }
                    >
                      <option value="all">全部变动</option>
                      <option value="positive">仅增加 (+)</option>
                      <option value="negative">仅消耗 / 扣减 (-)</option>
                    </select>
                  </Field>
                  <Field label="算力类型">
                    <select
                      className={controlClassName}
                      value={creditLogFilters?.creditType}
                      onChange={(event) =>
                        onCreditLogFiltersChange?.({
                          creditType: event.target
                            .value as CreditLogFilters["creditType"],
                        })
                      }
                    >
                      <option value="all">全部类型</option>
                      <option value="FREE">免费算力</option>
                      <option value="PAID">付费算力</option>
                    </select>
                  </Field>
                  <Field label="变动来源">
                    <select
                      className={controlClassName}
                      value={creditLogFilters?.actionType}
                      onChange={(event) =>
                        onCreditLogFiltersChange?.({
                          actionType: event.target
                            .value as CreditLogFilters["actionType"],
                        })
                      }
                    >
                      <option value="all">全部来源</option>
                      {actionTypeOptions.map((type) => (
                        <option key={type} value={type}>
                          {formatActionTypeLabel(type)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              ) : (
                <>
                  <Field label="模型名称">
                    <input
                      className={controlClassName}
                      value={tokenRecordFilters?.model ?? ""}
                      onChange={(event) =>
                        onTokenRecordFiltersChange?.({
                          model: event.target.value,
                        })
                      }
                      placeholder="输入模型名称关键词"
                    />
                  </Field>
                  <Field label="请求路径">
                    <input
                      className={controlClassName}
                      value={tokenRecordFilters?.requestPath ?? ""}
                      onChange={(event) =>
                        onTokenRecordFiltersChange?.({
                          requestPath: event.target.value,
                        })
                      }
                      placeholder="例如 /shl_analyze 或 /karat"
                    />
                  </Field>
                  <Field label="来源 IP">
                    <input
                      className={controlClassName}
                      value={tokenRecordFilters?.ip ?? ""}
                      onChange={(event) =>
                        onTokenRecordFiltersChange?.({
                          ip: event.target.value,
                        })
                      }
                      placeholder="输入来源 IP"
                    />
                  </Field>
                  <Field label="最小 Token 数">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className={controlClassName}
                      value={tokenRecordFilters?.minTokens ?? ""}
                      onChange={(event) =>
                        onTokenRecordFiltersChange?.({
                          minTokens: event.target.value,
                        })
                      }
                      placeholder="不限"
                    />
                  </Field>
                  <Field label="最大 Token 数">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className={controlClassName}
                      value={tokenRecordFilters?.maxTokens ?? ""}
                      onChange={(event) =>
                        onTokenRecordFiltersChange?.({
                          maxTokens: event.target.value,
                        })
                      }
                      placeholder="不限"
                    />
                  </Field>
                </>
              )}
              <Field label="开始时间">
                <input
                  type="datetime-local"
                  max={logFilters?.endAt || undefined}
                  className={controlClassName}
                  value={logFilters?.startAt ?? ""}
                  onChange={(event) =>
                    changeDates({ startAt: event.target.value })
                  }
                />
              </Field>
              <Field label="结束时间">
                <input
                  type="datetime-local"
                  min={logFilters?.startAt || undefined}
                  className={controlClassName}
                  value={logFilters?.endAt ?? ""}
                  onChange={(event) =>
                    changeDates({ endAt: event.target.value })
                  }
                />
              </Field>
            </>
          )}
          <Field label="每页条数">
            <select
              className={controlClassName}
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} 条
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
    </section>
  );
}
