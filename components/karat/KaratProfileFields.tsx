"use client";

import { useId, useState } from "react";
import { BadgeCheck, Building2, Hash, Phone, Search, UserCheck } from "lucide-react";
import type {
  KaratProfileOverviewResponse,
  KaratUserProfileData,
  KaratUserProfileUpdatePayload,
} from "@/interfaces/karat";

export function readKaratProfileForm(
  form: HTMLFormElement,
  original: KaratUserProfileData,
): KaratUserProfileUpdatePayload {
  const fields = new FormData(form);
  // The account owner and an administrator may edit this profile concurrently.
  const changes: KaratUserProfileUpdatePayload = {};
  for (const { name } of textFields) {
    const value = fields.get(name)?.toString().trim() || null;
    if (value !== (original[name] ?? null)) changes[name] = value;
  }
  for (const name of ["department_id", "spm_user_id"] as const) {
    const value = fields.get(name);
    const id = value ? Number(value) : null;
    if (id !== (original[name] ?? null)) changes[name] = id;
  }
  return changes;
}

const textFields = [
  { name: "real_name", label: "真实姓名", maxLength: 100, placeholder: "张三 / San Zhang", icon: BadgeCheck },
  { name: "employee_id", label: "工号", maxLength: 64, placeholder: "A-10248", icon: Hash },
  { name: "phone", label: "手机号", maxLength: 30, placeholder: "13800138000", icon: Phone },
] as const;

export default function KaratProfileFields({
  data: { profile, departments, spms },
  currentAdminId,
  disabled,
}: {
  data: KaratProfileOverviewResponse;
  currentAdminId?: number;
  disabled?: boolean;
}) {
  const selectId = useId();
  const [selectedSpm, setSelectedSpm] = useState(String(profile.spm_user_id ?? ""));
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const options = spms.filter((spm) => spm.user_id !== profile.user_id);
  const matches = options.filter((spm) =>
    [spm.display_name, spm.username, spm.real_name, spm.employee_id, spm.department_name]
      .join(" ").toLowerCase().includes(query)
  );
  const selected = options.find((spm) => String(spm.user_id) === selectedSpm);
  // Preserve the current value while narrowing the options with a search.
  const visible = selected && !matches.includes(selected) ? [selected, ...matches] : matches;
  const canClaim =
    currentAdminId != null &&
    selectedSpm !== String(currentAdminId) &&
    options.some((spm) => spm.user_id === currentAdminId);
  const accent = currentAdminId == null ? "text-indigo-500" : "text-teal-600";
  const fieldClass = `h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none transition focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-800 ${
    currentAdminId == null ? "focus:border-indigo-500" : "focus:border-teal-600"
  }`;
  const labelClass = "flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200";

  return (
    <fieldset className="min-w-0 space-y-4" disabled={disabled}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {textFields.map(({ name, label, maxLength, placeholder, icon: Icon }) => (
          <label key={name} className="block min-w-0 space-y-1.5">
            <span className={labelClass}>
              <Icon size={16} className={accent} />
              {label}（选填）
            </span>
            <input
              className={fieldClass}
              name={name}
              type={name === "phone" ? "tel" : "text"}
              autoComplete="off"
              maxLength={maxLength}
              defaultValue={profile[name] ?? ""}
              placeholder={placeholder}
            />
          </label>
        ))}
        <label className="block min-w-0 space-y-1.5">
          <span className={labelClass}>
            <Building2 size={16} className={accent} />
            公司 / 部门（选填）
          </span>
          <select className={fieldClass} name="department_id" defaultValue={profile.department_id ?? ""}>
            <option value="">未选择部门</option>
            {departments
              .filter((d) => d.is_active !== false || d.id === profile.department_id)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}{d.is_active === false ? "（已停用）" : ""}
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={selectId} className={labelClass}>
            <UserCheck size={16} className={accent} />
            直属上级 SPM（选填）
          </label>
          {canClaim && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedSpm(String(currentAdminId));
              }}
              className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
            >
              设为我的考生
            </button>
          )}
          {options.length > 6 && (
            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute top-3 left-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                aria-label="搜索 SPM 姓名或工号"
                placeholder="搜索 SPM 姓名或工号"
                className={`${fieldClass} pl-8`}
              />
            </div>
          )}
        </div>
        <select
          className={fieldClass}
          id={selectId}
          name="spm_user_id"
          value={selectedSpm}
          onChange={(e) => setSelectedSpm(e.target.value)}
        >
          <option value="">未关联直属上级</option>
          {visible.map((spm) => (
            <option key={spm.user_id} value={spm.user_id}>
              {spm.display_name}
              {currentAdminId != null && spm.department_name ? ` · ${spm.department_name}` : ""}
              {spm.real_name && spm.username !== spm.real_name ? ` (@${spm.username})` : ""}
            </option>
          ))}
        </select>
        {query && matches.length === 0 && (
          <p className="text-sm text-slate-500" role="status">没有匹配的 SPM，当前选择保持不变。</p>
        )}
      </div>
    </fieldset>
  );
}
