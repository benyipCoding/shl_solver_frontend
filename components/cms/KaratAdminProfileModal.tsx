"use client";

import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { LoaderCircle, UserCog, X } from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import KaratProfileFields, { readKaratProfileForm } from "@/components/karat/KaratProfileFields";
import type { KaratUserProfileData } from "@/interfaces/karat";
import type { KaratAdminProfileModalResponse } from "@/interfaces/karatAdmin";
import ModalFrame from "./ModalFrame";

interface Props {
  targetUserId: number;
  currentAdminId: number;
  onClose: () => void;
  onSaved: (updated: KaratUserProfileData) => void;
}

export default function KaratAdminProfileModal({
  targetUserId,
  currentAdminId,
  onClose,
  onSaved,
}: Props) {
  const { customFetch } = useFetch();
  const [saving, setSaving] = useState(false);
  const [modalData, setModalData] = useState<KaratAdminProfileModalResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const isEditingSelf = targetUserId === currentAdminId;
  const title = isEditingSelf ? "编辑我的 Karat 名片" : "维护考生档案与上级归属";
  const endpoint = `/api/admin/karat/users/${targetUserId}/profile`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const res = await customFetch(endpoint, { cache: "no-store", signal }, true);
        const payload = await res.json();
        if (signal.aborted) return;
        if (!res.ok || payload?.code !== 200 || payload.data?.profile?.user_id !== targetUserId) {
          setError(payload?.message || payload?.error || "无法加载考生资料。");
          return;
        }
        setModalData(payload.data);
      } catch {
        if (!signal.aborted) setError("无法加载考生资料，请重试。");
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, customFetch, endpoint, targetUserId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !modalData) return;
    const changes = readKaratProfileForm(event.currentTarget, modalData.profile);
    setSaving(true);
    setError("");
    try {
      const res = await customFetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      }, true);
      const payload = await res.json();
      if (!res.ok || payload?.code !== 200 || payload.data?.user_id !== targetUserId) {
        setError(payload?.message || payload?.error || "更新档案失败，请检查输入后重试。");
        return;
      }
      onSaved(payload.data);
      onClose();
      toast.success(isEditingSelf ? "您的 Karat 名片已更新" : "考生档案已更新");
    } catch {
      setError("保存档案失败，请重试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame open busy={saving} label={title} onClose={onClose}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h3 className="flex items-center gap-2 text-base font-bold">
            <UserCog size={18} className="shrink-0 text-teal-600" />
            {title}
          </h3>
          {modalData && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              @{modalData.profile.username} · {modalData.profile.email}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="关闭"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X size={18} />
        </button>
      </div>
      {modalData ? (
        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-sm">
          <KaratProfileFields data={modalData} currentAdminId={currentAdminId} disabled={saving} />
          <p className="text-slate-500 dark:text-slate-400">
            {isEditingSelf && modalData.profile.is_karat_admin
              ? "考生选择直属上级时可以看到您的姓名、用户名和工号。"
              : "资料仅用于 Karat。修改直属上级或部门后，历史场次也会按新归属统计。"}
          </p>
          {error && <p role="alert" className="text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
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
              保存更新
            </button>
          </div>
        </form>
      ) : error ? (
        <div className="space-y-3 p-8 text-center text-sm">
          <p role="alert">{error}</p>
          <button type="button" className="font-medium text-teal-600" onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}>
            重新加载
          </button>
        </div>
      ) : (
        <div role="status" className="flex h-52 items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
          正在读取档案与上级选项…
        </div>
      )}
    </ModalFrame>
  );
}
