"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "@/components/cms/CmsLink";
import toast from "react-hot-toast";
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import PageHeading from "@/components/cms/PageHeading";
import ModalFrame from "@/components/cms/ModalFrame";
import { formatDateTime } from "@/components/cms/format";
import type { KaratAdminDepartmentItem } from "@/interfaces/karatAdmin";

const endpoint = "/api/admin/karat/departments";

async function readDepartmentResponse<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.code !== 200 || payload.data == null) {
    const message = payload?.message || payload?.error || payload?.detail;
    throw new Error(typeof message === "string" ? message : fallback);
  }
  return payload.data;
}

export default function KaratDepartmentsCmsPage() {
  const { customFetch } = useFetch();
  const [items, setItems] = useState<KaratAdminDepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [dialog, setDialog] = useState<KaratAdminDepartmentItem | "create" | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const editing = dialog === "create" ? null : dialog;
  const busy = loading || saving;

  const loadDepartments = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await customFetch(endpoint, { cache: "no-store", signal }, true);
      const data = await readDepartmentResponse<KaratAdminDepartmentItem[]>(response, "加载部门列表失败");
      if (!Array.isArray(data)) throw new Error("部门列表格式异常");
      if (!signal?.aborted) setItems(data);
    } catch (error) {
      if (!signal?.aborted) {
        setLoadError(error instanceof Error ? error.message : "加载部门列表失败");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [customFetch]);

  useEffect(() => {
    const controller = new AbortController();
    void loadDepartments(controller.signal);
    return () => controller.abort();
  }, [loadDepartments]);

  const filteredItems = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return items;
    return items.filter(
      (d) =>
        d.name.toLowerCase().includes(kw) ||
        (d.description || "").toLowerCase().includes(kw)
    );
  }, [items, keyword]);

  const stats = useMemo(() => {
    const activeCount = items.filter((d) => d.is_active).length;
    const totalMembers = items.reduce((acc, d) => acc + (d.member_count || 0), 0);
    return {
      total: items.length,
      activeCount,
      totalMembers,
    };
  }, [items]);

  const openDialog = (item: KaratAdminDepartmentItem | "create") => {
    setFormError("");
    setDialog(item);
  };

  const saveDepartment = async (
    item: KaratAdminDepartmentItem | null,
    changes: Partial<Pick<KaratAdminDepartmentItem, "name" | "description" | "sort_order" | "is_active">>,
    message: string,
  ) => {
    if (busy) return;
    setSaving(true);
    setFormError("");
    try {
      const response = await customFetch(item ? `${endpoint}/${item.id}` : endpoint, {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      }, true);
      const updated = await readDepartmentResponse<KaratAdminDepartmentItem>(response, "保存部门失败");
      setItems((prev) => [...prev.filter((row) => row.id !== updated.id), updated]
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id));
      if (!item) setKeyword("");
      setDialog(null);
      toast.success(message);
    } catch (error) {
      const message = error instanceof Error ? error.message : "保存部门失败";
      if (dialog) setFormError(message);
      else toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      setFormError("请输入部门或公司名称");
      return;
    }
    void saveDepartment(editing, {
      name,
      description: String(form.get("description") ?? "").trim() || null,
      sort_order: Number(form.get("sort_order")),
      is_active: form.has("is_active"),
    }, editing ? "部门信息已更新" : "部门已创建");
  };

  const handleToggleActive = (item: KaratAdminDepartmentItem) => {
    void saveDepartment(item, { is_active: !item.is_active },
      item.is_active ? "已停用，保留现有成员的部门归属" : "已启用该部门");
  };

  const handleDelete = async (item: KaratAdminDepartmentItem) => {
    if (busy || !window.confirm(
      `确定删除「${item.name}」吗？\n\n将解除 ${item.member_count} 名用户的部门归属，保留用户账号、直属上级和考试记录。`
    )) return;
    setSaving(true);
    try {
      const response = await customFetch(`${endpoint}/${item.id}`, { method: "DELETE" }, true);
      await readDepartmentResponse(response, "删除部门失败");
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      toast.success(`已删除「${item.name}」`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除部门失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeading
        title="Karat 部门 / 公司管理"
        description="启用后，考生和管理员可以在 Karat 资料中选择该部门或公司。停用后保留已有归属。"
        icon={Building2}
      >
        <div className="flex flex-wrap gap-2">
          <Link
            href="/cms/karat"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            前往 Karat 洞察
            <ExternalLink size={14} />
          </Link>

          <button
            type="button"
            onClick={() => void loadDepartments()}
            disabled={busy}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            刷新
          </button>

          <button
            type="button"
            onClick={() => openDialog("create")}
            disabled={busy || !!loadError}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Plus size={16} />
            新增部门 / 公司
          </button>
        </div>
      </PageHeading>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>部门 / 公司总数</span>
            <Building2 size={17} className="text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{stats.total}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>考生端可选（启用中）</span>
            <CheckCircle2 size={17} className="text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>已关联部门的考生 / SPM</span>
            <Users size={17} className="text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {stats.totalMembers} 人
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            aria-label="搜索部门、公司或备注"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索部门、公司或备注"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-10 text-sm outline-none focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <span className="text-sm text-slate-500">
          共 {filteredItems.length} 项，排序值越小越靠前
        </span>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading && items.length === 0 ? (
          <div className="flex h-52 items-center justify-center gap-2.5 text-sm text-slate-500">
            <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
            正在加载部门数据…
          </div>
        ) : loadError ? (
          <div className="space-y-3 py-12 text-center text-sm">
            <p role="alert" className="text-rose-600 dark:text-rose-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadDepartments()}
              className="rounded-xl border border-teal-600 px-4 py-2 font-medium text-teal-700 dark:text-teal-300"
            >
              重新加载
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="space-y-3 py-16 text-center text-sm text-slate-500">
            <p>
              {items.length === 0
                ? "暂无部门或公司。"
                : "没有匹配的部门记录。"}
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={() => openDialog("create")}
                disabled={busy || !!loadError}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus size={15} />
                创建第一个部门
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Karat 部门与公司" className="block w-full text-left text-sm md:table md:min-w-[900px]">
              <thead className="hidden whitespace-nowrap md:table-header-group border-b border-slate-200 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">名称</th>
                  <th className="px-4 py-3.5 font-semibold">备注说明</th>
                  <th className="px-4 py-3.5 text-right font-semibold">
                    排序权重
                  </th>
                  <th className="px-4 py-3.5 text-right font-semibold">
                    已关联人数
                  </th>
                  <th className="px-4 py-3.5 font-semibold">状态</th>
                  <th className="px-4 py-3.5 font-semibold">创建时间</th>
                  <th className="px-5 py-3.5 text-right font-semibold">操作</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="grid grid-cols-2 items-center gap-2 p-4 hover:bg-slate-50/80 md:table-row md:p-0 dark:hover:bg-slate-800/40"
                  >
                    <td className="min-w-0 wrap-anywhere font-semibold text-slate-900 md:min-w-32 md:max-w-64 md:px-5 md:py-3.5 dark:text-slate-100">
                      {item.name}
                    </td>
                    <td className="col-span-2 wrap-anywhere text-slate-500 md:min-w-32 md:max-w-xs md:px-4 md:py-3.5 dark:text-slate-400">
                      {item.description || "—"}
                    </td>
                    <td className="tabular-nums md:px-4 md:py-3.5 md:text-right">
                      <span className="mr-1 text-slate-500 md:hidden">排序</span>
                      {item.sort_order}
                    </td>
                    <td className="text-right font-semibold tabular-nums whitespace-nowrap md:px-4 md:py-3.5">
                      <span className="mr-1 font-normal text-slate-500 md:hidden">已关联</span>
                      {item.member_count} 人
                    </td>
                    <td className="col-start-2 row-start-1 text-right whitespace-nowrap md:px-4 md:py-3.5 md:text-left">
                      {item.is_active ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 size={14} />
                          启用中
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          <XCircle size={14} />
                          已停用
                        </span>
                      )}
                    </td>
                    <td className="col-span-2 whitespace-nowrap text-slate-500 md:px-4 md:py-3.5 dark:text-slate-400">
                      <span className="mr-1 md:hidden">创建时间</span>
                      {item.created_at ? formatDateTime(item.created_at) : "—"}
                    </td>
                    <td className="col-span-2 text-right md:px-5 md:py-3.5">
                      <div className="flex flex-wrap items-center justify-end gap-2 whitespace-nowrap md:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => openDialog(item)}
                          disabled={busy}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border md:min-h-0 border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Pencil size={14} />
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          disabled={busy}
                          className="inline-flex min-h-10 items-center rounded-lg border md:min-h-0 border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {item.is_active ? "停用" : "启用"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          disabled={busy}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border md:min-h-0 border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-40 dark:text-rose-300"
                        >
                          <Trash2 size={14} />
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {dialog && (
        <ModalFrame
          open
          busy={saving}
          label={editing ? "编辑部门或公司" : "新增部门或公司"}
          onClose={() => {
            if (!saving) setDialog(null);
          }}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold">
                {editing ? "编辑部门 / 公司" : "新增部门 / 公司"}
              </h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                部门名称对所有考生可见，备注仅在后台展示。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDialog(null)}
              disabled={saving}
              aria-label="关闭"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X size={18} />
            </button>
          </div>
          <form onSubmit={handleSave} className="space-y-4 p-5 text-sm">
            <label className="block space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                部门 / 公司名称 <span className="text-rose-500">*</span>
              </span>
              <input
                type="text"
                required
                maxLength={120}
                name="name"
                disabled={saving}
                defaultValue={editing?.name ?? ""}
                placeholder="公司 A 或 公司 A 研发部"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                备注说明（选填）
              </span>
              <input
                type="text"
                maxLength={255}
                name="description"
                disabled={saving}
                defaultValue={editing?.description ?? ""}
                placeholder="2026 年备考专项批次"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  排序权重（越小越靠前）
                </span>
                <input
                  type="number"
                  name="sort_order"
                  min={-2147483648}
                  max={2147483647}
                  step={1}
                  disabled={saving}
                  defaultValue={editing?.sort_order ?? 0}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
                />
              </label>

              <div className="flex flex-col justify-end">
                <label className="flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 font-medium dark:border-slate-700 dark:bg-slate-800">
                  <input
                    type="checkbox"
                    name="is_active"
                    disabled={saving}
                    defaultChecked={editing?.is_active ?? true}
                    className="h-4 w-4 accent-teal-600"
                  />
                  启用此部门或公司
                </label>
              </div>
            </div>

            {formError && <p role="alert" className="text-rose-600 dark:text-rose-400">{formError}</p>}
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDialog(null)}
                disabled={saving}
                className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {editing ? "保存修改" : "立即创建"}
              </button>
            </div>
          </form>
        </ModalFrame>
      )}
    </div>
  );
}
