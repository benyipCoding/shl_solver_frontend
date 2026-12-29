"use client";

import { useEffect, useState } from "react";
import { Loader2, UserCircle2, X } from "lucide-react";
import toast from "react-hot-toast";
import ModalFrame from "@/components/cms/ModalFrame";
import { useFetch } from "@/context/FetchContext";
import type { KaratProfileOverviewResponse, KaratUserProfileData } from "@/interfaces/karat";
import KaratProfileFields, { readKaratProfileForm } from "./KaratProfileFields";

export default function KaratCandidateProfileModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (updated: KaratUserProfileData) => void;
}) {
  const { customFetch } = useFetch();
  const [data, setData] = useState<KaratProfileOverviewResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        const response = await customFetch("/api/karat/profile", { cache: "no-store", signal }, true);
        const body = await response.json();
        if (signal.aborted) return;
        if (
          !response.ok || !body?.profile?.user_id ||
          !Array.isArray(body.departments) || !Array.isArray(body.spms)
        ) {
          setError(body?.error || "暂时无法读取考生资料，请重试。");
          return;
        }
        setData(body);
      } catch {
        if (!signal.aborted) setError("暂时无法读取考生资料，请重试。");
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, customFetch]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !data) return;
    const payload = readKaratProfileForm(event.currentTarget, data.profile);
    setSaving(true);
    setError("");
    try {
      const response = await customFetch(
        "/api/karat/profile",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        true
      );
      const updated = await response.json();
      if (!response.ok || updated?.user_id !== data.profile.user_id) {
        setError(updated?.error || "未能保存考生资料，请重新加载后再试。");
        return;
      }
      onSaved(updated);
      onClose();
      toast.success("考生资料已保存");
    } catch {
      setError("保存考生资料失败，请稍后重试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame open busy={saving} onClose={onClose} label="Karat 考生资料">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <UserCircle2 className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            考生资料与直属上级
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            所有信息均可选填，不影响开考。仅用于 Karat 模拟考，超级管理员和 Karat 管理员可查看与修改。
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="关闭"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      {data ? (
        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-sm">
          <KaratProfileFields data={data} disabled={saving} />
          <p className="text-slate-500 dark:text-slate-400">
            关联直属上级后，您的模拟考进度和复盘报告会出现在该上级的团队列表中。
            {data.profile.is_karat_admin && "您也是 Karat 管理员，考生选择上级时可看到您的姓名或用户名和工号。"}
          </p>
          {error && <p role="alert" className="text-rose-600 dark:text-rose-400">{error}</p>}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-10 rounded-xl border border-slate-200 px-4 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              保存资料
            </button>
          </div>
        </form>
      ) : error ? (
        <div className="space-y-3 p-8 text-center text-sm">
          <p role="alert">{error}</p>
          <button
            type="button"
            className="rounded-xl border border-indigo-500 px-4 py-2 font-medium text-indigo-600 dark:text-indigo-400"
            onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            重新加载
          </button>
        </div>
      ) : (
        <div role="status" className="flex h-48 items-center justify-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
          正在读取考生资料…
        </div>
      )}
    </ModalFrame>
  );
}
