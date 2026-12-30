"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Loader2, UserCircle2, X } from "lucide-react";
import toast from "react-hot-toast";
import ModalFrame from "@/components/cms/ModalFrame";
import { useFetch } from "@/context/FetchContext";
import type { KaratProfileOverviewResponse, KaratUserProfileData } from "@/interfaces/karat";
import KaratProfileFields, {
  type KaratRequiredFieldErrors,
  readKaratProfileForm,
} from "./KaratProfileFields";

export default function KaratCandidateProfileModal({
  onClose,
  onSaved,
  requireForExam = false,
}: {
  onClose: () => void;
  onSaved: (updated: KaratUserProfileData) => void;
  requireForExam?: boolean;
}) {
  const { customFetch } = useFetch();
  const [data, setData] = useState<KaratProfileOverviewResponse | null>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<KaratRequiredFieldErrors>({});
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
    const form = event.currentTarget;
    const formData = new FormData(form);
    const realName = formData.get("real_name")?.toString().trim() || "";
    const phone = formData.get("phone")?.toString().trim() || "";
    const missing: KaratRequiredFieldErrors = {
      real_name: !realName,
      phone: !phone,
    };
    if (missing.real_name || missing.phone) {
      setFieldErrors(missing);
      setError(
        missing.real_name && missing.phone
          ? "请填写真实姓名和手机号后再继续。"
          : missing.real_name
            ? "请填写真实姓名后再继续。"
            : "请填写手机号后再继续。"
      );
      const firstInvalid = form.elements.namedItem(
        missing.real_name ? "real_name" : "phone"
      );
      if (firstInvalid instanceof HTMLElement) firstInvalid.focus();
      return;
    }

    const payload = readKaratProfileForm(form, data.profile);
    setSaving(true);
    setFieldErrors({});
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
      toast.success(
        requireForExam ? "考生资料已保存，正在为您创建考场…" : "考生资料已保存"
      );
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
            {requireForExam ? "开考前请完善考生资料" : "考生资料与直属上级"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            真实姓名与手机号为开考必填项，其余信息选填。资料仅用于 Karat 模拟考核对与团队归属，超级管理员和 Karat 管理员可查看与维护。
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
      <div className="px-5 pt-4">
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-bold text-amber-900 dark:text-amber-200">
              内测使用须知
            </p>
            <p>
              Karat 模拟考内测阶段仅面向
              <strong className="font-semibold">中软国际内部员工</strong>及
              <strong className="font-semibold">受邀外部候选人</strong>
              开放。请如实填写您的
              <strong className="font-semibold">真实姓名</strong>与
              <strong className="font-semibold">手机号</strong>
              以便身份核对；外部候选人（如 SPM 招聘新人）请同时在下方选择对接您的
              <strong className="font-semibold">直属上级 SPM</strong>。
            </p>
          </div>
        </div>
      </div>
      {data ? (
        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 pt-4 pb-5 text-sm">
          <KaratProfileFields
            data={data}
            disabled={saving}
            requireIdentity
            fieldErrors={fieldErrors}
            onClearFieldError={(field) =>
              setFieldErrors((prev) => ({ ...prev, [field]: false }))
            }
          />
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
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                requireForExam && <ArrowRight className="h-4 w-4" />
              )}
              {requireForExam ? "保存并开始考试" : "保存资料"}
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
