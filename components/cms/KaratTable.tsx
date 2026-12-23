"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ListFilter, Search } from "lucide-react";
import type { SortState } from "./table-utils";

interface KaratTableProps<T extends string> {
  label: string;
  variant: "domains" | "learners" | "sessions" | "bank";
  sort: SortState<T>;
  fields: Record<T, string>;
  ascendingFields?: T[];
  onSort: (sort: SortState<T>) => void;
  resetKey?: string;
  children: ReactNode;
}

export default function KaratTable<T extends string>({
  label, variant, sort, fields, ascendingFields = [], onSort, resetKey, children,
}: KaratTableProps<T>) {
  const viewport = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const [limit, setLimit] = useState(0);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() => {
      setLimit(Math.max(0, el.scrollWidth - el.clientWidth));
      setLeft(el.scrollLeft);
    });
    observer.observe(el);
    observer.observe(table.current!);
    return () => observer.disconnect();
  }, []);

  // Keep the columns in view when changing pages, filters or sort order.
  useEffect(() => {
    viewport.current!.scrollTop = 0;
  }, [resetKey, sort.sortBy, sort.sortOrder]);

  const descending = sort.sortOrder === "desc";
  const arrowClass = "grid size-8 place-items-center rounded-lg text-teal-700 hover:bg-teal-50 disabled:opacity-30 dark:text-teal-300 dark:hover:bg-slate-800";
  return (
    <div className="karat-table" data-table={variant}>
      {limit > 0 && (
        <div className="hidden items-center gap-2 border-b border-slate-200 px-2 py-1 md:flex dark:border-slate-800">
          <button
            type="button"
            className={arrowClass}
            aria-label={`${label}向左滚动`}
            disabled={left <= 0}
            onClick={() => viewport.current?.scrollBy({ left: -240 })}
          >
            <ChevronLeft size={18} />
          </button>
          <input
            type="range"
            aria-label={`${label}横向滚动`}
            aria-valuetext={`${Math.round((left / limit) * 100)}%`}
            min={0}
            max={limit}
            value={left}
            onChange={(event) => {
              const el = viewport.current!;
              el.scrollLeft = event.currentTarget.valueAsNumber;
              setLeft(el.scrollLeft);
            }}
            className="karat-scrollbar h-7 min-w-0 flex-1 cursor-ew-resize"
          />
          <button
            type="button"
            className={arrowClass}
            aria-label={`${label}向右滚动`}
            disabled={left >= limit - 0.5}
            onClick={() => viewport.current?.scrollBy({ left: 240 })}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 pb-3 text-sm md:hidden">
        <span className="text-slate-500 dark:text-slate-400">排序</span>
        <select
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
          aria-label={`${label}排序字段`}
          value={sort.sortBy}
          onChange={(event) => {
            const sortBy = event.target.value as T;
            onSort({ sortBy, sortOrder: ascendingFields.includes(sortBy) ? "asc" : "desc" });
          }}
        >
          {(variant === "domains" || variant === "bank") && (
            <option value="">默认排序</option>
          )}
          {(Object.keys(fields) as T[]).map((key) => (
            <option key={key} value={key}>{fields[key]}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!sort.sortBy}
          onClick={() => onSort({ ...sort, sortOrder: descending ? "asc" : "desc" })}
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
        >
          {descending ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          {descending ? "降序" : "升序"}
        </button>
      </div>
      <div
        ref={viewport}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="karat-viewport focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600"
        onScroll={(event) => setLeft(event.currentTarget.scrollLeft)}
      >
        <table ref={table} aria-label={label} className="w-full text-left text-sm">
          {children}
        </table>
      </div>
    </div>
  );
}

export function KaratFilters({
  search, onSearch, placeholder, active, children, summary,
}: {
  search: string;
  onSearch: (query: string) => void;
  placeholder: string;
  active: number;
  children: ReactNode;
  summary?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-sm md:gap-2.5 md:p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="relative min-w-0 flex-1 md:min-w-60">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          aria-label={placeholder}
          placeholder={placeholder}
          onChange={(event) => onSearch(event.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-base placeholder:text-sm md:h-10 md:text-sm dark:border-slate-700 dark:bg-slate-800"
        />
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="inline-flex h-11 items-center gap-1 rounded-xl bg-teal-50 px-2 font-medium text-teal-800 md:h-10 md:px-4 xl:hidden dark:bg-teal-950 dark:text-teal-200"
      >
        <ListFilter size={16} />
        {expanded ? "收起" : "筛选"}{active > 0 && ` (${active})`}
      </button>
      <div className={`${expanded ? "grid md:flex" : "hidden"} karat-filters w-full grid-cols-2 flex-wrap gap-2 xl:contents`}>
        {children}
      </div>
      {summary}
    </div>
  );
}
