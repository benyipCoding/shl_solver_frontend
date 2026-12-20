"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ListFilter,
  X,
} from "lucide-react";
import {
  getRelativeDateTimeRange,
  type RelativeDatePreset,
  type SortOrder,
} from "./table-utils";

interface TableHeaderCellProps {
  label: string;
  align?: "left" | "right";
  className?: string;
  sortKey?: string;
  activeSortBy?: string;
  activeSortOrder?: SortOrder;
  defaultSortOrder?: SortOrder;
  sortTooltip?: string;
  onSort?: (key: string, defaultOrder: SortOrder) => void;
  filterActive?: boolean;
  filterTitle?: string;
  onClearFilter?: () => void;
  renderFilter?: (close: () => void) => ReactNode;
}

const POPOVER_WIDTH = 288;
const VIEWPORT_PADDING = 12;

export default function TableHeaderCell({
  label,
  align = "left",
  className = "whitespace-nowrap px-5 py-3 text-xs font-medium text-slate-500",
  sortKey,
  activeSortBy,
  activeSortOrder = "desc",
  defaultSortOrder = "desc",
  sortTooltip,
  onSort,
  filterActive = false,
  filterTitle,
  onClearFilter,
  renderFilter,
}: TableHeaderCellProps) {
  const isSorted = Boolean(sortKey && activeSortBy === sortKey);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;
    const rect = trigger.getBoundingClientRect();
    const popoverHeight = popover.offsetHeight || 260;
    const maxLeft = Math.max(
      VIEWPORT_PADDING,
      window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING,
    );
    const preferredLeft =
      align === "right" ? rect.right - POPOVER_WIDTH : rect.left;
    const left = Math.min(Math.max(VIEWPORT_PADDING, preferredLeft), maxLeft);

    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING;
    const top =
      spaceBelow >= popoverHeight || rect.top < popoverHeight + 16
        ? Math.min(
            rect.bottom + 8,
            Math.max(
              VIEWPORT_PADDING,
              window.innerHeight - popoverHeight - VIEWPORT_PADDING,
            ),
          )
        : Math.max(VIEWPORT_PADDING, rect.top - popoverHeight - 8);

    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;
    popover.style.visibility = "visible";
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleResize = () => updatePosition();
    const handleScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && popoverRef.current?.contains(target)) return;
      updatePosition();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, updatePosition]);

  const ariaSort = sortKey
    ? isSorted
      ? activeSortOrder === "asc"
        ? "ascending"
        : "descending"
      : "none"
    : undefined;

  const sortLabel = sortTooltip
    ? sortTooltip
    : isSorted
      ? `按${label}排序（当前${activeSortOrder === "asc" ? "升序" : "降序"}，点击切换）`
      : `按${label}排序（默认${defaultSortOrder === "asc" ? "升序" : "降序"}）`;

  const close = () => setOpen(false);

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`${className} ${align === "right" ? "text-right" : "text-left"}`}
    >
      <div
        className={`inline-flex items-center gap-1 ${align === "right" ? "justify-end" : "justify-start"}`}
      >
        {sortKey && onSort ? (
          <button
            type="button"
            title={sortLabel}
            aria-label={sortLabel}
            onClick={() => onSort(sortKey, defaultSortOrder)}
            className={`group inline-flex items-center gap-1 rounded-md px-1 py-0.5 -mx-1 transition-colors ${
              isSorted
                ? "font-semibold text-teal-700 dark:text-teal-300"
                : "hover:text-slate-800 dark:hover:text-slate-100"
            }`}
          >
            <span>{label}</span>
            {isSorted ? (
              activeSortOrder === "asc" ? (
                <ArrowUp
                  size={13}
                  className="shrink-0 text-teal-700 dark:text-teal-300"
                />
              ) : (
                <ArrowDown
                  size={13}
                  className="shrink-0 text-teal-700 dark:text-teal-300"
                />
              )
            ) : (
              <ArrowUpDown
                size={13}
                className="shrink-0 text-slate-400/75 transition-colors group-hover:text-slate-600 dark:group-hover:text-slate-200"
              />
            )}
          </button>
        ) : (
          <span>{label}</span>
        )}

        {renderFilter && (
          <button
            ref={triggerRef}
            type="button"
            aria-label={`筛选 ${label}`}
            aria-expanded={open}
            aria-haspopup="dialog"
            title={`筛选 ${label}${filterActive ? "（已生效）" : ""}`}
            onClick={(event) => {
              event.stopPropagation();
              setOpen((prev) => !prev);
            }}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
              filterActive
                ? "bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30"
                : open
                  ? "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <ListFilter size={13} />
          </button>
        )}
      </div>

      {open &&
        renderFilter &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={filterTitle || `筛选 ${label}`}
            style={{
              position: "fixed",
              top: -9999,
              left: -9999,
              width: POPOVER_WIDTH,
              maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
              visibility: "hidden",
            }}
            className="z-50 rounded-xl border border-slate-200 bg-white p-3.5 text-left text-sm font-normal text-slate-700 shadow-xl ring-1 ring-slate-900/5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {filterTitle || `筛选：${label}`}
              </span>
              <div className="flex items-center gap-1.5">
                {filterActive && onClearFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearFilter();
                      close();
                    }}
                    className="rounded px-1.5 py-0.5 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                  >
                    清除
                  </button>
                )}
                <button
                  type="button"
                  aria-label="关闭筛选弹窗"
                  onClick={close}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="space-y-3">{renderFilter(close)}</div>
          </div>,
          document.body,
        )}
    </th>
  );
}

export const popoverInputClassName =
  "h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200";

export function ColumnFilterOptionList<T extends string>({
  value,
  options,
  onChange,
  closeAfterSelect = true,
  onClose,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
  closeAfterSelect?: boolean;
  onClose?: () => void;
}) {
  return (
    <div className="max-h-60 space-y-1 overflow-y-auto pr-0.5">
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              onChange(opt.value);
              if (closeAfterSelect) onClose?.();
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
              selected
                ? "bg-teal-50 font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200"
                : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <span className="truncate">{opt.label}</span>
            {selected && <Check size={13} className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

export function ColumnDateRangeFilter({
  startAt,
  endAt,
  presets = [
    { key: "today", label: "今日" },
    { key: "7d", label: "近 7 天" },
    { key: "30d", label: "近 30 天" },
  ],
  onChange,
}: {
  startAt: string;
  endAt: string;
  presets?: readonly { key: RelativeDatePreset; label: string }[];
  onChange: (updates: { startAt?: string; endAt?: string }) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.key}
            type="button"
            onClick={() => onChange(getRelativeDateTimeRange(preset.key))}
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600 dark:hover:text-teal-300"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span>开始时间</span>
        <input
          type="datetime-local"
          max={endAt || undefined}
          value={startAt}
          onChange={(event) => onChange({ startAt: event.target.value })}
          className={popoverInputClassName}
        />
      </label>
      <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span>结束时间</span>
        <input
          type="datetime-local"
          min={startAt || undefined}
          value={endAt}
          onChange={(event) => onChange({ endAt: event.target.value })}
          className={popoverInputClassName}
        />
      </label>
    </div>
  );
}

export function ColumnNumberRangeFilter({
  min,
  max,
  minPlaceholder = "最小值",
  maxPlaceholder = "最大值",
  presets,
  onChange,
}: {
  min: string;
  max: string;
  minPlaceholder?: string;
  maxPlaceholder?: string;
  presets?: readonly { label: string; min: string; max: string }[];
  onChange: (updates: { min?: string; max?: string }) => void;
}) {
  return (
    <div className="space-y-2.5">
      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active = min === preset.min && max === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange({ min: preset.min, max: preset.max })}
                className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-500/15 dark:text-teal-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>最小</span>
          <input
            type="number"
            min={0}
            step={1}
            value={min}
            placeholder={minPlaceholder}
            onChange={(event) => onChange({ min: event.target.value })}
            className={popoverInputClassName}
          />
        </label>
        <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>最大</span>
          <input
            type="number"
            min={0}
            step={1}
            value={max}
            placeholder={maxPlaceholder}
            onChange={(event) => onChange({ max: event.target.value })}
            className={popoverInputClassName}
          />
        </label>
      </div>
    </div>
  );
}
