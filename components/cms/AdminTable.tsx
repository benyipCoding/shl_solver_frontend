"use client";

import type { ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  PencilLine,
} from "lucide-react";
import type {
  AdminCreditLogItem,
  AdminSortBy,
  AdminTabId,
  AdminTokenRecordItem,
  AdminUserSummary,
  AdminWalletSummary,
  CreditLogFilters,
  PaginationMeta,
  SortOrder,
  UserFilters,
  WalletFilters,
} from "@/interfaces/cms";
import { actionTypeOptions } from "./api";
import {
  formatActionTypeLabel,
  formatCreditTypeLabel,
  formatDate,
  formatDateTime,
  formatNumber,
  getActiveStatus,
  getAmountTone,
  getUserRole,
} from "./format";
import type { DEFAULT_CMS_FILTERS } from "./list-data";
import TableHeaderCell, {
  ColumnDateRangeFilter,
  ColumnFilterOptionList,
  ColumnNumberRangeFilter,
  popoverInputClassName,
} from "./TableHeaderCell";

type CombinedFilters = typeof DEFAULT_CMS_FILTERS;

interface AdminTableProps {
  activeTab: AdminTabId;
  users?: AdminUserSummary[];
  wallets?: AdminWalletSummary[];
  creditLogs?: AdminCreditLogItem[];
  tokenRecords?: AdminTokenRecordItem[];
  filters: CombinedFilters;
  sortBy: AdminSortBy;
  sortOrder: SortOrder;
  pagination: PaginationMeta;
  loading: boolean;
  error: string | null;
  selectedDetailId: number | null;
  onFiltersChange: (updates: Partial<CombinedFilters>) => void;
  onSortChange: (sortKey: string, defaultOrder: SortOrder) => void;
  onSetSort: (sortBy: AdminSortBy, sortOrder: SortOrder) => void;
  onSelectRow: (id: number) => void;
  onEditUser?: (user: AdminUserSummary) => void;
  onRechargeWallet?: (wallet: AdminWalletSummary) => void;
  onDeductWallet?: (wallet: AdminWalletSummary) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}

interface Row {
  id: number;
  name: string;
  email: string | null;
  userId: number;
  fields: { label: string; value: ReactNode }[];
  actions?: ReactNode;
}

interface ColumnConfig {
  key: string;
  label: string;
  sortKey?: AdminSortBy;
  defaultSortOrder?: SortOrder;
  filterActive?: boolean;
  filterTitle?: string;
  onClearFilter?: () => void;
  renderFilter?: (close: () => void) => ReactNode;
}

interface MobileSortOption {
  value: string;
  label: string;
  sortBy: AdminSortBy;
  sortOrder: SortOrder;
}

const MOBILE_SORT_OPTIONS: Record<AdminTabId, MobileSortOption[]> = {
  users: [
    { value: "created_at:desc", label: "注册时间：最新优先", sortBy: "created_at", sortOrder: "desc" },
    { value: "created_at:asc", label: "注册时间：最早优先", sortBy: "created_at", sortOrder: "asc" },
    { value: "wallet_total_credits:desc", label: "算力余额：高 → 低", sortBy: "wallet_total_credits", sortOrder: "desc" },
    { value: "wallet_total_credits:asc", label: "算力余额：低 → 高", sortBy: "wallet_total_credits", sortOrder: "asc" },
    { value: "total_token_count:desc", label: "累计 Token：高 → 低", sortBy: "total_token_count", sortOrder: "desc" },
    { value: "total_token_count:asc", label: "累计 Token：低 → 高", sortBy: "total_token_count", sortOrder: "asc" },
    { value: "username:asc", label: "用户名：A → Z", sortBy: "username", sortOrder: "asc" },
    { value: "username:desc", label: "用户名：Z → A", sortBy: "username", sortOrder: "desc" },
  ],
  wallets: [
    { value: ":desc", label: "默认排序（最新注册）", sortBy: "", sortOrder: "desc" },
    { value: "total_credits:desc", label: "总余额：高 → 低", sortBy: "total_credits", sortOrder: "desc" },
    { value: "total_credits:asc", label: "总余额：低 → 高", sortBy: "total_credits", sortOrder: "asc" },
    { value: "paid_credits:desc", label: "付费算力：高 → 低", sortBy: "paid_credits", sortOrder: "desc" },
    { value: "paid_credits:asc", label: "付费算力：低 → 高", sortBy: "paid_credits", sortOrder: "asc" },
    { value: "free_credits:desc", label: "免费算力：高 → 低", sortBy: "free_credits", sortOrder: "desc" },
    { value: "free_credits:asc", label: "免费算力：低 → 高", sortBy: "free_credits", sortOrder: "asc" },
    { value: "last_reset_date:desc", label: "最近重置：最新优先", sortBy: "last_reset_date", sortOrder: "desc" },
    { value: "last_reset_date:asc", label: "最近重置：最早优先", sortBy: "last_reset_date", sortOrder: "asc" },
    { value: "username:asc", label: "用户名：A → Z", sortBy: "username", sortOrder: "asc" },
  ],
  creditLogs: [
    { value: "created_at:desc", label: "时间：最新优先", sortBy: "created_at", sortOrder: "desc" },
    { value: "created_at:asc", label: "时间：最早优先", sortBy: "created_at", sortOrder: "asc" },
    { value: "amount:desc", label: "变动算力：高 → 低", sortBy: "amount", sortOrder: "desc" },
    { value: "amount:asc", label: "变动算力：低 → 高", sortBy: "amount", sortOrder: "asc" },
    { value: "balance_after:desc", label: "变动后余额：高 → 低", sortBy: "balance_after", sortOrder: "desc" },
    { value: "balance_after:asc", label: "变动后余额：低 → 高", sortBy: "balance_after", sortOrder: "asc" },
    { value: "username:asc", label: "用户名：A → Z", sortBy: "username", sortOrder: "asc" },
  ],
  tokenRecords: [
    { value: "created_at:desc", label: "调用时间：最新优先", sortBy: "created_at", sortOrder: "desc" },
    { value: "created_at:asc", label: "调用时间：最早优先", sortBy: "created_at", sortOrder: "asc" },
    { value: "token_count:desc", label: "Token 数：高 → 低", sortBy: "token_count", sortOrder: "desc" },
    { value: "token_count:asc", label: "Token 数：低 → 高", sortBy: "token_count", sortOrder: "asc" },
    { value: "model:asc", label: "模型：A → Z", sortBy: "model", sortOrder: "asc" },
    { value: "username:asc", label: "用户名：A → Z", sortBy: "username", sortOrder: "asc" },
  ],
};

const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-teal-300";
const number = (value: number) => (
  <span className="font-medium tabular-nums">{formatNumber(value)}</span>
);
const badge = (value: { label: string; className: string }) => (
  <span
    className={`inline-flex rounded-md border px-2 py-0.5 text-xs ${value.className}`}
  >
    {value.label}
  </span>
);

function buildColumns(
  activeTab: AdminTabId,
  filters: CombinedFilters,
  onFiltersChange: (updates: Partial<CombinedFilters>) => void,
): ColumnConfig[] {
  if (activeTab === "users") {
    const roleFilterActive =
      filters.isActive !== "all" ||
      filters.isStaff !== "all" ||
      filters.isSuperuser !== "all" ||
      filters.canUseKaratAutopilot !== "all";
    return [
      {
        key: "user",
        label: "用户",
        sortKey: "username",
        defaultSortOrder: "asc",
      },
      {
        key: "statusRole",
        label: "状态 / 角色",
        filterActive: roleFilterActive,
        filterTitle: "筛选状态与角色",
        onClearFilter: () =>
          onFiltersChange({
            isActive: "all",
            isStaff: "all",
            isSuperuser: "all",
            canUseKaratAutopilot: "all",
          }),
        renderFilter: () => (
          <div className="space-y-2.5">
            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>账号状态</span>
              <select
                className={popoverInputClassName}
                value={filters.isActive}
                onChange={(event) =>
                  onFiltersChange({
                    isActive: event.target.value as UserFilters["isActive"],
                  })
                }
              >
                <option value="all">全部状态</option>
                <option value="true">正常</option>
                <option value="false">禁用</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>工作人员</span>
              <select
                className={popoverInputClassName}
                value={filters.isStaff}
                onChange={(event) =>
                  onFiltersChange({
                    isStaff: event.target.value as UserFilters["isStaff"],
                  })
                }
              >
                <option value="all">全部</option>
                <option value="true">仅工作人员</option>
                <option value="false">排除工作人员</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>超级管理员</span>
              <select
                className={popoverInputClassName}
                value={filters.isSuperuser}
                onChange={(event) =>
                  onFiltersChange({
                    isSuperuser: event.target
                      .value as UserFilters["isSuperuser"],
                  })
                }
              >
                <option value="all">全部</option>
                <option value="true">仅超级管理员</option>
                <option value="false">排除超级管理员</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Karat 直通车</span>
              <select
                className={popoverInputClassName}
                value={filters.canUseKaratAutopilot}
                onChange={(event) =>
                  onFiltersChange({
                    canUseKaratAutopilot: event.target
                      .value as UserFilters["canUseKaratAutopilot"],
                  })
                }
              >
                <option value="all">全部</option>
                <option value="true">仅已授权</option>
                <option value="false">未授权</option>
              </select>
            </label>
          </div>
        ),
      },
      {
        key: "credits",
        label: "算力余额",
        sortKey: "wallet_total_credits",
        defaultSortOrder: "desc",
        filterActive: Boolean(filters.minCredits || filters.maxCredits),
        filterTitle: "筛选算力余额",
        onClearFilter: () =>
          onFiltersChange({ minCredits: "", maxCredits: "" }),
        renderFilter: () => (
          <ColumnNumberRangeFilter
            min={filters.minCredits}
            max={filters.maxCredits}
            presets={[
              { label: "有余额 (>0)", min: "1", max: "" },
              { label: "余额为 0", min: "0", max: "0" },
              { label: "≥ 100", min: "100", max: "" },
            ]}
            onChange={({ min, max }) =>
              onFiltersChange({
                ...(min !== undefined ? { minCredits: min } : {}),
                ...(max !== undefined ? { maxCredits: max } : {}),
              })
            }
          />
        ),
      },
      {
        key: "tokens",
        label: "累计 Token",
        sortKey: "total_token_count",
        defaultSortOrder: "desc",
      },
      {
        key: "createdAt",
        label: "注册时间",
        sortKey: "created_at",
        defaultSortOrder: "desc",
        filterActive: Boolean(filters.startAt || filters.endAt),
        filterTitle: "筛选注册时间",
        onClearFilter: () => onFiltersChange({ startAt: "", endAt: "" }),
        renderFilter: () => (
          <ColumnDateRangeFilter
            startAt={filters.startAt}
            endAt={filters.endAt}
            onChange={(updates) => onFiltersChange(updates)}
          />
        ),
      },
    ];
  }

  if (activeTab === "wallets") {
    return [
      {
        key: "user",
        label: "用户",
        sortKey: "username",
        defaultSortOrder: "asc",
        filterActive: filters.onlyWithWallet,
        filterTitle: "钱包开通状态",
        onClearFilter: () => onFiltersChange({ onlyWithWallet: false }),
        renderFilter: () => (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-700"
              checked={filters.onlyWithWallet}
              onChange={(event) =>
                onFiltersChange({ onlyWithWallet: event.target.checked })
              }
            />
            仅显示已开通钱包的用户
          </label>
        ),
      },
      {
        key: "freeCredits",
        label: "免费算力",
        sortKey: "free_credits",
        defaultSortOrder: "desc",
      },
      {
        key: "paidCredits",
        label: "付费算力",
        sortKey: "paid_credits",
        defaultSortOrder: "desc",
        filterActive: filters.hasPaidCredits !== "all",
        filterTitle: "筛选付费算力",
        onClearFilter: () => onFiltersChange({ hasPaidCredits: "all" }),
        renderFilter: (close) => (
          <ColumnFilterOptionList<WalletFilters["hasPaidCredits"]>
            value={filters.hasPaidCredits}
            options={[
              { value: "all", label: "全部用户" },
              { value: "true", label: "仅有付费算力 (>0)" },
              { value: "false", label: "无付费算力 (=0)" },
            ]}
            onChange={(hasPaidCredits) => onFiltersChange({ hasPaidCredits })}
            onClose={close}
          />
        ),
      },
      {
        key: "totalCredits",
        label: "总余额",
        sortKey: "total_credits",
        defaultSortOrder: "desc",
        filterActive: Boolean(
          filters.minTotalCredits || filters.maxTotalCredits,
        ),
        filterTitle: "筛选总算力余额",
        onClearFilter: () =>
          onFiltersChange({ minTotalCredits: "", maxTotalCredits: "" }),
        renderFilter: () => (
          <ColumnNumberRangeFilter
            min={filters.minTotalCredits}
            max={filters.maxTotalCredits}
            presets={[
              { label: "有余额 (>0)", min: "1", max: "" },
              { label: "余额为 0", min: "0", max: "0" },
              { label: "≥ 100", min: "100", max: "" },
            ]}
            onChange={({ min, max }) =>
              onFiltersChange({
                ...(min !== undefined ? { minTotalCredits: min } : {}),
                ...(max !== undefined ? { maxTotalCredits: max } : {}),
              })
            }
          />
        ),
      },
      {
        key: "lastResetDate",
        label: "最近重置",
        sortKey: "last_reset_date",
        defaultSortOrder: "desc",
      },
    ];
  }

  if (activeTab === "creditLogs") {
    return [
      {
        key: "user",
        label: "用户",
        sortKey: "username",
        defaultSortOrder: "asc",
        filterActive: Boolean(filters.userId),
        filterTitle: "按用户 ID 筛选",
        onClearFilter: () => onFiltersChange({ userId: "" }),
        renderFilter: () => (
          <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>用户 ID</span>
            <input
              type="number"
              min={1}
              step={1}
              value={filters.userId}
              placeholder="输入精确用户 ID"
              onChange={(event) =>
                onFiltersChange({ userId: event.target.value })
              }
              className={popoverInputClassName}
            />
          </label>
        ),
      },
      {
        key: "amount",
        label: "变动算力",
        sortKey: "amount",
        defaultSortOrder: "desc",
        filterActive: filters.amountDirection !== "all",
        filterTitle: "筛选变动方向",
        onClearFilter: () => onFiltersChange({ amountDirection: "all" }),
        renderFilter: (close) => (
          <ColumnFilterOptionList<CreditLogFilters["amountDirection"]>
            value={filters.amountDirection}
            options={[
              { value: "all", label: "全部变动" },
              { value: "positive", label: "仅增加（充值 / 赠送 +）" },
              { value: "negative", label: "仅消耗 / 扣减（-）" },
            ]}
            onChange={(amountDirection) => onFiltersChange({ amountDirection })}
            onClose={close}
          />
        ),
      },
      {
        key: "creditType",
        label: "算力类型",
        filterActive: filters.creditType !== "all",
        filterTitle: "筛选算力类型",
        onClearFilter: () => onFiltersChange({ creditType: "all" }),
        renderFilter: (close) => (
          <ColumnFilterOptionList<CreditLogFilters["creditType"]>
            value={filters.creditType}
            options={[
              { value: "all", label: "全部类型" },
              { value: "FREE", label: "免费点数" },
              { value: "PAID", label: "付费点数" },
            ]}
            onChange={(creditType) => onFiltersChange({ creditType })}
            onClose={close}
          />
        ),
      },
      {
        key: "actionType",
        label: "变动来源",
        filterActive: filters.actionType !== "all",
        filterTitle: "筛选变动来源",
        onClearFilter: () => onFiltersChange({ actionType: "all" }),
        renderFilter: (close) => (
          <ColumnFilterOptionList<CreditLogFilters["actionType"]>
            value={filters.actionType}
            options={[
              { value: "all", label: "全部来源" },
              ...actionTypeOptions.map((type) => ({
                value: type,
                label: formatActionTypeLabel(type),
              })),
            ]}
            onChange={(actionType) => onFiltersChange({ actionType })}
            onClose={close}
          />
        ),
      },
      {
        key: "balanceAfter",
        label: "变动后余额",
        sortKey: "balance_after",
        defaultSortOrder: "desc",
      },
      {
        key: "createdAt",
        label: "时间",
        sortKey: "created_at",
        defaultSortOrder: "desc",
        filterActive: Boolean(filters.startAt || filters.endAt),
        filterTitle: "筛选流水时间",
        onClearFilter: () => onFiltersChange({ startAt: "", endAt: "" }),
        renderFilter: () => (
          <ColumnDateRangeFilter
            startAt={filters.startAt}
            endAt={filters.endAt}
            presets={[
              { key: "24h", label: "近 24 小时" },
              { key: "7d", label: "近 7 天" },
              { key: "30d", label: "近 30 天" },
            ]}
            onChange={(updates) => onFiltersChange(updates)}
          />
        ),
      },
    ];
  }

  return [
    {
      key: "user",
      label: "用户",
      sortKey: "username",
      defaultSortOrder: "asc",
      filterActive: Boolean(filters.userId),
      filterTitle: "按用户 ID 筛选",
      onClearFilter: () => onFiltersChange({ userId: "" }),
      renderFilter: () => (
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>用户 ID</span>
          <input
            type="number"
            min={1}
            step={1}
            value={filters.userId}
            placeholder="输入精确用户 ID"
            onChange={(event) => onFiltersChange({ userId: event.target.value })}
            className={popoverInputClassName}
          />
        </label>
      ),
    },
    {
      key: "model",
      label: "模型",
      sortKey: "model",
      defaultSortOrder: "asc",
      filterActive: Boolean(filters.model),
      filterTitle: "筛选模型名称",
      onClearFilter: () => onFiltersChange({ model: "" }),
      renderFilter: () => (
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>模型关键词（不区分大小写）</span>
          <input
            type="text"
            value={filters.model}
            placeholder="例如 gemini、flash、gpt"
            onChange={(event) => onFiltersChange({ model: event.target.value })}
            className={popoverInputClassName}
          />
        </label>
      ),
    },
    {
      key: "requestPath",
      label: "请求路径",
      filterActive: Boolean(filters.requestPath),
      filterTitle: "筛选请求路径",
      onClearFilter: () => onFiltersChange({ requestPath: "" }),
      renderFilter: () => (
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>路径关键词</span>
          <input
            type="text"
            value={filters.requestPath}
            placeholder="例如 /shl_analyze、/karat"
            onChange={(event) =>
              onFiltersChange({ requestPath: event.target.value })
            }
            className={popoverInputClassName}
          />
        </label>
      ),
    },
    {
      key: "tokenCount",
      label: "Token 数",
      sortKey: "token_count",
      defaultSortOrder: "desc",
      filterActive: Boolean(filters.minTokens || filters.maxTokens),
      filterTitle: "筛选 Token 数量",
      onClearFilter: () => onFiltersChange({ minTokens: "", maxTokens: "" }),
      renderFilter: () => (
        <ColumnNumberRangeFilter
          min={filters.minTokens}
          max={filters.maxTokens}
          presets={[
            { label: "≥ 1,000", min: "1000", max: "" },
            { label: "≥ 10,000", min: "10000", max: "" },
            { label: "≥ 50,000", min: "50000", max: "" },
          ]}
          onChange={({ min, max }) =>
            onFiltersChange({
              ...(min !== undefined ? { minTokens: min } : {}),
              ...(max !== undefined ? { maxTokens: max } : {}),
            })
          }
        />
      ),
    },
    {
      key: "ip",
      label: "来源 IP",
      filterActive: Boolean(filters.ip),
      filterTitle: "筛选来源 IP",
      onClearFilter: () => onFiltersChange({ ip: "" }),
      renderFilter: () => (
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>IP 地址关键词</span>
          <input
            type="text"
            value={filters.ip}
            placeholder="例如 127.0.0.1"
            onChange={(event) => onFiltersChange({ ip: event.target.value })}
            className={popoverInputClassName}
          />
        </label>
      ),
    },
    {
      key: "createdAt",
      label: "调用时间",
      sortKey: "created_at",
      defaultSortOrder: "desc",
      filterActive: Boolean(filters.startAt || filters.endAt),
      filterTitle: "筛选调用时间",
      onClearFilter: () => onFiltersChange({ startAt: "", endAt: "" }),
      renderFilter: () => (
        <ColumnDateRangeFilter
          startAt={filters.startAt}
          endAt={filters.endAt}
          presets={[
            { key: "24h", label: "近 24 小时" },
            { key: "7d", label: "近 7 天" },
            { key: "30d", label: "近 30 天" },
          ]}
          onChange={(updates) => onFiltersChange(updates)}
        />
      ),
    },
  ];
}

export default function AdminTable(props: AdminTableProps) {
  const {
    activeTab,
    filters,
    sortBy,
    sortOrder,
    pagination,
    loading,
    error,
    selectedDetailId,
    onFiltersChange,
    onSortChange,
    onSetSort,
    onSelectRow,
    onPageChange,
    onRetry,
  } = props;

  const columns = buildColumns(activeTab, filters, onFiltersChange);
  const mobileSortOptions = MOBILE_SORT_OPTIONS[activeTab];
  const currentMobileSortValue = `${sortBy}:${sortOrder}`;

  let rows: Row[] = [];
  if (activeTab === "users")
    rows = (props.users ?? []).map((user) => ({
      id: user.id,
      userId: user.id,
      name: user.username,
      email: user.email,
      fields: [
        {
          label: "状态 / 角色",
          value: (
            <div className="flex flex-wrap gap-1.5">
              {badge(getActiveStatus(user.is_active))}
              {badge(getUserRole(user))}
              {user.can_use_karat_autopilot &&
                badge({
                  label: "⚡ Karat 直通车",
                  className:
                    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
                })}
            </div>
          ),
        },
        { label: "算力余额", value: number(user.wallet_total_credits) },
        { label: "累计 Token", value: number(user.total_token_count) },
        { label: "注册时间", value: formatDateTime(user.created_at) },
      ],
      actions: (
        <button
          className={actionClass}
          onClick={() => props.onEditUser?.(user)}
        >
          <PencilLine size={14} />
          编辑
        </button>
      ),
    }));
  if (activeTab === "wallets")
    rows = (props.wallets ?? []).map((wallet) => ({
      id: wallet.user_id,
      userId: wallet.user_id,
      name: wallet.username,
      email: wallet.email,
      fields: [
        { label: "免费算力", value: number(wallet.free_credits) },
        { label: "付费算力", value: number(wallet.paid_credits) },
        {
          label: "总余额",
          value: (
            <span className="text-teal-700 dark:text-teal-300">
              {number(wallet.total_credits)}
            </span>
          ),
        },
        { label: "最近重置", value: formatDate(wallet.last_reset_date) },
      ],
      actions: (
        <>
          <button
            className={actionClass}
            onClick={() => props.onRechargeWallet?.(wallet)}
          >
            <ArrowUpRight size={14} />
            充值
          </button>
          <button
            className={`${actionClass} hover:border-rose-300 hover:text-rose-600`}
            onClick={() => props.onDeductWallet?.(wallet)}
            disabled={wallet.total_credits <= 0}
          >
            <ArrowDownLeft size={14} />
            扣减
          </button>
        </>
      ),
    }));
  if (activeTab === "creditLogs")
    rows = (props.creditLogs ?? []).map((log) => ({
      id: log.id,
      userId: log.user_id,
      name: log.username || `用户 #${log.user_id}`,
      email: log.email,
      fields: [
        {
          label: "变动算力",
          value: (
            <span
              className={`font-semibold tabular-nums ${getAmountTone(log.amount)}`}
            >
              {log.amount > 0 ? "+" : ""}
              {formatNumber(log.amount)}
            </span>
          ),
        },
        { label: "算力类型", value: formatCreditTypeLabel(log.credit_type) },
        { label: "变动来源", value: formatActionTypeLabel(log.action_type) },
        { label: "变动后余额", value: number(log.balance_after) },
        { label: "时间", value: formatDateTime(log.created_at) },
      ],
    }));
  if (activeTab === "tokenRecords")
    rows = (props.tokenRecords ?? []).map((record) => ({
      id: record.id,
      userId: record.user_id,
      name: record.username || `用户 #${record.user_id}`,
      email: record.email,
      fields: [
        { label: "模型", value: record.model || "—" },
        {
          label: "请求路径",
          value: (
            <span
              className="block max-w-56 truncate font-mono text-xs"
              title={record.request_path ?? undefined}
            >
              {record.request_path || "—"}
            </span>
          ),
        },
        { label: "Token 数", value: number(record.token_count) },
        {
          label: "来源 IP",
          value: <span className="font-mono text-xs">{record.ip}</span>,
        },
        { label: "调用时间", value: formatDateTime(record.created_at) },
      ],
    }));

  const identity = (row: Row) => (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300"
      >
        {row.name.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0">
        <button
          onClick={() => onSelectRow(row.id)}
          className="block max-w-full truncate text-left text-sm font-semibold text-slate-800 hover:text-teal-700 dark:text-slate-100"
        >
          {row.name}
        </button>
        <p
          className="mt-1 max-w-60 truncate text-xs text-slate-400"
          title={row.email ?? undefined}
        >
          {row.email || `ID ${row.userId}`}
        </p>
      </div>
    </div>
  );

  const actions = (row: Row) => (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {row.actions}
      <button
        aria-label={`查看 ${row.name} 的详情`}
        onClick={() => onSelectRow(row.id)}
        className={actionClass}
      >
        <Eye size={14} />
        <span className="xl:hidden">详情</span>
      </button>
    </div>
  );

  const emptyState = (
    <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
      <Inbox size={32} strokeWidth={1.2} className="text-slate-300" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
        {error ? "暂时无法加载数据" : "没有找到匹配的记录"}
      </p>
      <p className="text-xs text-slate-400">
        {error ? "请稍后重新加载" : "试试其他关键词，或重置筛选条件"}
      </p>
    </div>
  );

  return (
    <section
      aria-label="查询结果"
      aria-busy={loading}
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-slate-800">
        <div className="flex items-center gap-2 text-sm font-medium">
          查询结果
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs tabular-nums text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            {pagination.total ? formatNumber(pagination.total) : "—"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-slate-500 md:hidden dark:text-slate-400">
            <span className="sr-only">排序方式</span>
            <select
              aria-label="排序方式"
              value={
                mobileSortOptions.some(
                  (opt) => opt.value === currentMobileSortValue,
                )
                  ? currentMobileSortValue
                  : mobileSortOptions[0].value
              }
              onChange={(event) => {
                const chosen = mobileSortOptions.find(
                  (opt) => opt.value === event.target.value,
                );
                if (chosen) onSetSort(chosen.sortBy, chosen.sortOrder);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {mobileSortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <span className="hidden text-xs text-slate-400 md:inline">
            点击列标题可排序或筛选 · 点击用户查看详情
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-100 bg-rose-50 px-5 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <span>
            {rows.length ? "更新失败，当前显示上次结果。" : ""}
            {error}
          </span>
          <button
            onClick={onRetry}
            disabled={loading}
            className="min-h-10 shrink-0 font-semibold underline underline-offset-4"
          >
            重新加载
          </button>
        </div>
      )}

      {/* Mobile card list */}
      <div className="md:hidden">
        {!rows.length ? (
          emptyState
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => (
              <article
                key={row.id}
                className={`min-w-0 p-4 ${selectedDetailId === row.id ? "bg-teal-50/50 dark:bg-teal-500/5" : ""}`}
              >
                {identity(row)}
                <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
                  {row.fields.map((field) => (
                    <div key={field.label} className="min-w-0">
                      <dt className="text-xs text-slate-400">{field.label}</dt>
                      <dd className="mt-1.5 wrap-anywhere text-sm text-slate-700 dark:text-slate-200">
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {actions(row)}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Desktop table (always renders headers so column filters remain accessible even on empty results) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-slate-50/80 dark:bg-slate-950/30">
            <tr>
              {columns.map((col) => (
                <TableHeaderCell
                  key={col.key}
                  label={col.label}
                  sortKey={col.sortKey}
                  activeSortBy={sortBy}
                  activeSortOrder={sortOrder}
                  defaultSortOrder={col.defaultSortOrder}
                  onSort={col.sortKey ? onSortChange : undefined}
                  filterActive={col.filterActive}
                  filterTitle={col.filterTitle}
                  onClearFilter={col.onClearFilter}
                  renderFilter={col.renderFilter}
                />
              ))}
              <th
                scope="col"
                className="whitespace-nowrap px-5 py-3 text-right text-xs font-medium text-slate-500"
              >
                操作
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {!rows.length ? (
              <tr>
                <td colSpan={columns.length + 1}>{emptyState}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className={
                    selectedDetailId === row.id
                      ? "bg-teal-50/50 dark:bg-teal-500/5"
                      : "hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  }
                >
                  <td className="px-5 py-4">{identity(row)}</td>
                  {row.fields.map((field) => (
                    <td
                      key={field.label}
                      className="whitespace-nowrap px-5 py-4 text-slate-600 dark:text-slate-300"
                    >
                      {field.value}
                    </td>
                  ))}
                  <td className="px-5 py-4">{actions(row)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5 dark:border-slate-800">
        <p>
          共 {formatNumber(pagination.total)} 条 · 第 {pagination.page} /{" "}
          {Math.max(1, pagination.total_pages)} 页
        </p>
        <div className="flex gap-2">
          <button
            aria-label="上一页"
            disabled={loading || pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className={actionClass}
          >
            <ChevronLeft size={16} />
            上一页
          </button>
          <button
            aria-label="下一页"
            disabled={loading || pagination.page >= pagination.total_pages}
            onClick={() => onPageChange(pagination.page + 1)}
            className={actionClass}
          >
            下一页
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
