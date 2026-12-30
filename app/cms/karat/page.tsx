"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/cms/CmsLink";
import toast from "react-hot-toast";
import {
  Activity,
  AlertTriangle,
  Award,
  Ban,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Filter,
  Gauge,
  Headphones,
  Link2,
  LoaderCircle,
  MessageSquareText,
  Printer,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  TrendingUp,
  UserCog,
  Users,
} from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import { useCmsAccess } from "@/components/cms/layout/AuthGuard";
import PageHeading from "@/components/cms/PageHeading";
import KaratAdminProfileModal from "@/components/cms/KaratAdminProfileModal";
import KaratDailyTrendChart from "@/components/cms/KaratDailyTrendChart";
import KaratExamBanAuditDrawer from "@/components/cms/KaratExamBanAuditDrawer";
import KaratExamBanModal from "@/components/cms/KaratExamBanModal";
import KaratSessionInspectorDrawer from "@/components/cms/KaratSessionInspectorDrawer";
import KaratBankMaintenance from "@/components/cms/KaratBankMaintenance";
import KaratQuotaRequests from "@/components/cms/KaratQuotaRequests";
import KaratTable, { KaratCardField, KaratFilters, useKaratCards } from "@/components/cms/KaratTable";
import "./karat.css";
import TableHeaderCell, {
  ColumnFilterOptionList,
  popoverInputClassName,
} from "@/components/cms/TableHeaderCell";
import {
  sortClientItems,
  toggleSortState,
  type SortOrder,
  type SortState,
} from "@/components/cms/table-utils";
import { formatDateTime, formatNumber } from "@/components/cms/format";
import {
  KaratEvaluationReport,
  KaratShareStatus,
} from "@/interfaces/karat";
import {
  KaratAdminFilterOptionsResponse,
  KaratAdminLearnerIdentity,
  KaratAdminOverview,
  KaratAdminQuestionSetItem,
  KaratAdminSessionDetail,
  KaratAdminSessionItem,
  KaratAdminSessionListResponse,
} from "@/interfaces/karatAdmin";
import {
  downloadKaratReportMarkdown,
  printKaratReportAsPdf,
} from "@/utils/karatReportExport";

const DOMAIN_LABELS: Record<string, string> = {
  backend: "后端工程",
  frontend: "前端工程",
  data: "数据分析与数据工程",
  devops: "DevOps / SRE",
  qa: "测试开发 / QA",
  ml_ai: "AI / 算法工程",
};

const DIM_LABELS: Record<string, string> = {
  problem_solving: "需求拆解 & 方案设计",
  working_code: "可运行代码 & 隐藏用例",
  complexity_analysis: "技术问答 & 工程权衡",
  autonomy_pacing: "独立解题 & 节奏掌控",
  english_communication: "口语表达 & 长题干审题",
};

function bankStatusLabel(status: string): string {
  return status === "superseded" ? "已归档" : status;
}

function tierBadgeClass(rec?: string | null): string {
  switch (rec) {
    case "Fast Track":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "Invite to Next Round":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "Requires Further Review":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "Do Not Pursue":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";
    default:
      return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700";
  }
}

function fmtDurationMin(sec: number): string {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m${s}s`;
}

function LearnerIdentity({
  learner,
  currentAdminId,
  onEdit,
  onManageBan,
}: {
  learner: KaratAdminLearnerIdentity;
  currentAdminId: number;
  onEdit: (userId: number) => void;
  onManageBan: (userId: number) => void;
}) {
  const banned = Boolean(learner.is_exam_banned);
  const canManageBan = learner.user_id !== currentAdminId;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold">{learner.real_name || learner.username}</span>
        {learner.employee_id && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm dark:bg-slate-800">
            {learner.employee_id}
          </span>
        )}
        <button
          type="button"
          onClick={() => onEdit(learner.user_id)}
          title="维护考生姓名、工号、部门与 SPM 归属"
          className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-sm text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
        >
          <UserCog size={13} />资料
        </button>
        {banned ? (
          <button
            type="button"
            onClick={() => onManageBan(learner.user_id)}
            title="该考生已被禁止创建新考试，点击查看操作人审计记录或解除禁考"
            className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-sm font-semibold text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
          >
            <Ban size={13} />已禁考
          </button>
        ) : (
          canManageBan && (
            <button
              type="button"
              onClick={() => onManageBan(learner.user_id)}
              title="禁止该考生创建新的模拟考（进行中的考试不受影响）"
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-sm text-slate-600 hover:border-rose-500 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-rose-300"
            >
              <Ban size={13} />禁考
            </button>
          )
        )}
      </div>
      {banned && (
        <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
          已禁考（操作人：{learner.exam_banned_by_name || "管理员"}
          {learner.exam_ban_reason ? ` · ${learner.exam_ban_reason}` : ""}）
        </div>
      )}
      <div className="text-sm text-teal-700 dark:text-teal-300">
        {learner.department_name && `${learner.department_name} · `}
        SPM：{learner.spm_display_name || "未关联"}
      </div>
      <div className="text-sm text-slate-500 dark:text-slate-400">
        {[learner.phone, learner.real_name && `@${learner.username}`, learner.email].filter(Boolean).join(" · ")}
      </div>
    </div>
  );
}

// A slower response for another team must never overwrite the current selection.
function useInsightsData<T>(path: string | null, refresh: number, fallback: string) {
  const { customFetch } = useFetch();
  const [data, setData] = useState<T | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      setLoadedPath(null);
      setError("");
      try {
        const res = await customFetch(path, { cache: "no-store", signal }, true);
        const payload = await res.json();
        if (signal.aborted) return;
        if (!res.ok || payload?.code !== 200 || payload.data == null) {
          throw new Error(payload?.message || payload?.error || fallback);
        }
        setData(payload.data);
      } catch (error) {
        if (!signal.aborted) {
          setData(null);
          const message = error instanceof Error ? error.message : fallback;
          setError(message);
          toast.error(message);
        }
      } finally {
        if (!signal.aborted) setLoadedPath(path);
      }
    };
    void load();
    return () => controller.abort();
  }, [customFetch, fallback, path, refresh]);
  const loading = !!path && loadedPath !== path;
  return { data: loading ? null : data, setData, loading, error: loading ? "" : error };
}

export default function KaratAdminCmsPage() {
  const { customFetch } = useFetch();
  const { userId: currentAdminId, isSuperuser, isKaratAdmin } = useCmsAccess();
  const defaultSpmFilter = isSuperuser ? "all" : "mine";
  const cards = useKaratCards();
  const Row = cards ? "li" : "tr";
  const Cell = cards ? KaratCardField : "td";
  const panelClass = cards
    ? ""
    : "overflow-clip rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";

  const [mainTab, setMainTab] = useState<"overview" | "sessions" | "bank">(
    "overview"
  );
  const [days, setDays] = useState<number | "all">(30);
  const [refreshKey, setRefreshKey] = useState(0);

  const [spmFilter, setSpmFilter] = useState<string>(defaultSpmFilter);
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [editingProfileUserId, setEditingProfileUserId] = useState<
    number | null
  >(null);
  const [banningUserId, setBanningUserId] = useState<number | null>(null);

  // Overview state
  const [domainSort, setDomainSort] = useState<
    SortState<"sessions" | "completion_rate" | "avg_score" | "avg_hints">
  >({ sortBy: "", sortOrder: "desc" });
  const [learnerSort, setLearnerSort] = useState<
    SortState<
      "total_sessions" | "best_score" | "score_lift" | "debrief_questions"
    >
  >({ sortBy: "total_sessions", sortOrder: "desc" });

  // Sessions state
  const sessionsPanel = useRef<HTMLDivElement>(null);
  const scrollAfterLoad = useRef(false);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [langFilter, setLangFilter] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [redoFilter, setRedoFilter] = useState<"" | "true" | "false">("");
  const [phaseFilter, setPhaseFilter] = useState("");
  const [recFilter, setRecFilter] = useState("");
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [bannedOnly, setBannedOnly] = useState(false);
  const [sessionSort, setSessionSort] = useState<
    SortState<
      | "created_at"
      | "username"
      | "unlocked_part"
      | "overall_score"
      | "avg_latency_ms"
      | "friction_count"
    >
  >({ sortBy: "created_at", sortOrder: "desc" });

  // Question bank state
  const [questionSets, setQuestionSets] = useState<KaratAdminQuestionSetItem[]>(
    []
  );
  const [loadingBank, setLoadingBank] = useState(false);
  const [updatingQsetId, setUpdatingQsetId] = useState<number | null>(null);
  const [bankKeyword, setBankKeyword] = useState("");
  const [bankDomainFilter, setBankDomainFilter] = useState("");
  const [bankLevelFilter, setBankLevelFilter] = useState("");
  const [bankSourceFilter, setBankSourceFilter] = useState<
    "" | "seeded" | "custom"
  >("");
  const [bankStatusFilter, setBankStatusFilter] = useState("");
  const [bankSort, setBankSort] = useState<
    SortState<
      | "title"
      | "domain"
      | "sessions_count"
      | "completion_rate"
      | "avg_score"
      | "avg_hints"
    >
  >({ sortBy: "", sortOrder: "desc" });

  // Inspector drawer state
  const [inspectedUid, openSessionInspector] = useState<string | null>(null);
  const {
    data: drawerDetail, setData: setDrawerDetail, loading: drawerLoading, error: drawerError,
  } = useInsightsData<KaratAdminSessionDetail>(
    inspectedUid ? `/api/admin/karat/sessions/${encodeURIComponent(inspectedUid)}` : null,
    0, "无法加载场次回放详情",
  );
  const [shareBusyUid, setShareBusyUid] = useState<string | null>(null);
  const [exportBusyUid, setExportBusyUid] = useState<string | null>(null);

  const scope = new URLSearchParams({ spm_filter: spmFilter, department_filter: departmentFilter });
  if (days !== "all") scope.set("days", String(days));
  const sessionParams = new URLSearchParams(scope);
  sessionParams.set("page", String(page));
  sessionParams.set("page_size", "20");
  if (keyword.trim()) sessionParams.set("keyword", keyword.trim());
  if (domainFilter) sessionParams.set("domain", domainFilter);
  if (langFilter) sessionParams.set("interview_language", langFilter);
  if (modeFilter) sessionParams.set("mode", modeFilter);
  if (redoFilter) sessionParams.set("is_redo", redoFilter);
  if (phaseFilter) sessionParams.set("phase", phaseFilter);
  if (recFilter) sessionParams.set("recommendation", recFilter);
  if (anomalyOnly) sessionParams.set("anomaly_only", "true");
  if (bannedOnly) sessionParams.set("banned_only", "true");
  if (sessionSort.sortBy) {
    sessionParams.set("sort_by", sessionSort.sortBy);
    sessionParams.set("sort_order", sessionSort.sortOrder);
  }
  const { data: filterOptions } = useInsightsData<KaratAdminFilterOptionsResponse>(
    "/api/admin/karat/filter-options", refreshKey, "加载 SPM 和部门列表失败，请刷新重试。",
  );
  const { data: overview, loading: loadingOverview } = useInsightsData<KaratAdminOverview>(
    `/api/admin/karat/overview?${scope}`, refreshKey, "加载 Karat 运营概览失败",
  );
  const { data: sessionsData, setData: setSessionsData, loading: loadingSessions } =
    useInsightsData<KaratAdminSessionListResponse>(
      mainTab === "sessions" ? `/api/admin/karat/sessions?${sessionParams}` : null,
      refreshKey, "加载 Karat 场次列表失败",
    );

  const loadQuestionBank = useCallback(async () => {
    setLoadingBank(true);
    try {
      const res = await customFetch("/api/admin/karat/question-sets", {}, true);
      const payload = await res.json();
      if (!res.ok || (payload?.code && payload.code !== 200)) {
        toast.error(payload?.message || payload?.error || "加载题库指标失败");
        return;
      }
      setQuestionSets(Array.isArray(payload.data) ? payload.data : []);
    } catch {
      toast.error("加载题库指标失败");
    } finally {
      setLoadingBank(false);
    }
  }, [customFetch]);

  useEffect(() => {
    if (mainTab === "bank") void loadQuestionBank();
  }, [loadQuestionBank, mainTab]);

  const syncShareStateInUi = useCallback(
    (sessionUid: string, status: KaratShareStatus) => {
      setSessionsData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) =>
                it.session_uid === sessionUid
                  ? {
                      ...it,
                      is_shared: status.is_shared,
                      share_token: status.share_token ?? null,
                      shared_at: status.shared_at ?? null,
                    }
                  : it
              ),
            }
          : prev
      );
      setDrawerDetail((prev) =>
        prev && prev.session.session_uid === sessionUid
          ? {
              ...prev,
              session: {
                ...prev.session,
                is_shared: status.is_shared,
                share_token: status.share_token ?? null,
                shared_at: status.shared_at ?? null,
              },
            }
          : prev
      );
    },
    [setDrawerDetail, setSessionsData]
  );

  const handleAdminEnableOrCopyShare = useCallback(
    async (sessionUid: string, existingToken?: string | null) => {
      if (existingToken && typeof window !== "undefined") {
        const url = `${window.location.origin}/karat/shared/${existingToken}`;
        try {
          await navigator.clipboard.writeText(url);
          toast.success("已复制公开只读分享链接");
        } catch {
          toast.success(`分享链接：${url}`);
        }
        return;
      }
      setShareBusyUid(sessionUid);
      try {
        const res = await customFetch(
          `/api/admin/karat/sessions/${encodeURIComponent(sessionUid)}/share`,
          { method: "POST" },
          true
        );
        const payload = await res.json();
        if (!res.ok || (payload?.code && payload.code !== 200)) {
          toast.error(payload?.message || payload?.error || "开启分享失败");
          return;
        }
        const status: KaratShareStatus = payload.data ?? payload;
        syncShareStateInUi(sessionUid, status);
        if (status.share_token && typeof window !== "undefined") {
          const url = `${window.location.origin}/karat/shared/${status.share_token}`;
          try {
            await navigator.clipboard.writeText(url);
            toast.success("已开启只读分享，链接已复制到剪贴板");
          } catch {
            toast.success("已开启只读分享链接");
          }
        }
      } catch {
        toast.error("开启分享请求异常");
      } finally {
        setShareBusyUid(null);
      }
    },
    [customFetch, syncShareStateInUi]
  );

  const handleAdminRevokeShare = useCallback(
    async (sessionUid: string) => {
      setShareBusyUid(sessionUid);
      try {
        const res = await customFetch(
          `/api/admin/karat/sessions/${encodeURIComponent(sessionUid)}/share`,
          { method: "DELETE" },
          true
        );
        const payload = await res.json();
        if (!res.ok || (payload?.code && payload.code !== 200)) {
          toast.error(payload?.message || payload?.error || "关闭分享失败");
          return;
        }
        syncShareStateInUi(sessionUid, {
          is_shared: false,
          share_token: null,
          shared_at: null,
        });
        toast.success("已关闭分享，原链接已立即失效");
      } catch {
        toast.error("关闭分享请求异常");
      } finally {
        setShareBusyUid(null);
      }
    },
    [customFetch, syncShareStateInUi]
  );

  const handleAdminExportReport = useCallback(
    async (
      sessionUid: string,
      format: "pdf" | "md",
      candidate: KaratAdminLearnerIdentity
    ) => {
      setExportBusyUid(sessionUid);
      try {
        const res = await customFetch(
          `/api/admin/karat/sessions/${encodeURIComponent(sessionUid)}/report`,
          {},
          true
        );
        const payload = await res.json();
        if (!res.ok || (payload?.code && payload.code !== 200)) {
          toast.error(
            payload?.message || payload?.error || "获取评估报告失败（可能尚未完成评估）"
          );
          return;
        }
        const reportData: KaratEvaluationReport = payload.data ?? payload;
        const options = {
          candidateName: [candidate.real_name || candidate.username, candidate.employee_id].filter(Boolean).join(" · "),
          candidateEmail: candidate.email,
          candidatePhone: candidate.phone,
          candidateDepartment: candidate.department_name,
          candidateSpm: candidate.spm_display_name,
        };
        if (format === "pdf") {
          printKaratReportAsPdf(reportData, options);
        } else {
          downloadKaratReportMarkdown(reportData, options);
          toast.success("已导出 Markdown 评估报告");
        }
      } catch {
        toast.error("导出评估报告失败");
      } finally {
        setExportBusyUid(null);
      }
    },
    [customFetch]
  );

  const jumpToFilteredSessions = (opts: {
    anomaly?: boolean;
    phase?: string;
    domain?: string;
  }) => {
    setPage(1);
    setAnomalyOnly(Boolean(opts.anomaly));
    setPhaseFilter(opts.phase || "");
    setDomainFilter(opts.domain || "");
    setModeFilter("");
    setRedoFilter("");
    setMainTab("sessions");
    window.scrollTo({ top: 0 });
  };

  const changePage = (next: number) => {
    scrollAfterLoad.current = true;
    setPage(next);
  };

  useLayoutEffect(() => {
    const panel = sessionsPanel.current;
    if (!panel) {
      scrollAfterLoad.current = false;
      return;
    }
    // A pinned header can trigger a server-side sort or filter far down the list.
    // Remember the position before the loading placeholder is replaced.
    if (loadingSessions) {
      if (!cards && panel.getBoundingClientRect().top < parseFloat(getComputedStyle(panel).scrollMarginTop)) {
        scrollAfterLoad.current = true;
      }
      return;
    }
    if (!scrollAfterLoad.current) return;
    scrollAfterLoad.current = false;
    panel.scrollIntoView({ block: "start", behavior: "instant" });
  }, [cards, loadingSessions, page]);

  const resetSessionFilters = (scope = defaultSpmFilter) => {
    setPage(1);
    setSpmFilter(scope);
    setDepartmentFilter("all");
    setKeyword("");
    setDomainFilter("");
    setLangFilter("");
    setModeFilter("");
    setRedoFilter("");
    setPhaseFilter("");
    setRecFilter("");
    setAnomalyOnly(false);
    setBannedOnly(false);
    setSessionSort({ sortBy: "created_at", sortOrder: "desc" });
  };

  const resetBankFilters = () => {
    setBankKeyword("");
    setBankDomainFilter("");
    setBankLevelFilter("");
    setBankSourceFilter("");
    setBankStatusFilter("");
    setBankSort({ sortBy: "", sortOrder: "desc" });
  };

  const sortedDomainStats = useMemo(() => {
    const items = overview?.domain_stats ?? [];
    if (!domainSort.sortBy) return items;
    return sortClientItems(
      items,
      (ds) => {
        if (domainSort.sortBy === "sessions") return ds.sessions;
        if (domainSort.sortBy === "completion_rate")
          return ds.sessions ? ds.completion_rate : null;
        if (domainSort.sortBy === "avg_score") return ds.avg_score;
        return ds.sessions ? ds.avg_hints : null;
      },
      domainSort.sortOrder,
    );
  }, [domainSort, overview]);

  const sortedTopLearners = useMemo(() => {
    const items = overview?.top_learners ?? [];
    if (!learnerSort.sortBy) return items;
    return sortClientItems(
      items,
      (u) => {
        if (learnerSort.sortBy === "total_sessions") return u.total_sessions;
        if (learnerSort.sortBy === "best_score") return u.best_score;
        if (learnerSort.sortBy === "score_lift") return u.score_lift;
        return u.debrief_questions;
      },
      learnerSort.sortOrder,
    );
  }, [learnerSort, overview]);

  const availableBankLevels = useMemo(
    () =>
      Array.from(new Set(questionSets.map((q) => q.level).filter(Boolean))).sort(),
    [questionSets],
  );

  const availableBankStatuses = useMemo(
    () =>
      Array.from(
        new Set(questionSets.map((q) => q.verification_status).filter(Boolean)),
      ).sort(),
    [questionSets],
  );

  const filteredQuestionSets = useMemo(() => {
    const normalizedKw = bankKeyword.trim().toLowerCase();
    const filtered = questionSets.filter((q) => {
      if (bankDomainFilter && q.domain !== bankDomainFilter) return false;
      if (bankLevelFilter && q.level !== bankLevelFilter) return false;
      if (bankSourceFilter === "seeded" && !q.is_seeded) return false;
      if (bankSourceFilter === "custom" && q.is_seeded) return false;
      if (bankStatusFilter && q.verification_status !== bankStatusFilter)
        return false;
      if (normalizedKw) {
        if (/^#\d+$/.test(normalizedKw)) return normalizedKw === `#${q.id}`;
        const haystack = [
          q.title,
          q.title_zh,
          q.slug,
          q.creator_username || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(normalizedKw)) return false;
      }
      return true;
    });

    if (!bankSort.sortBy) return filtered;
    return sortClientItems(
      filtered,
      (q) => {
        if (bankSort.sortBy === "title") return q.title_zh || q.title;
        if (bankSort.sortBy === "domain") return DOMAIN_LABELS[q.domain] || q.domain;
        if (bankSort.sortBy === "sessions_count") return q.sessions_count;
        if (bankSort.sortBy === "completion_rate")
          return q.sessions_count ? q.completion_rate : null;
        if (bankSort.sortBy === "avg_score") return q.avg_score;
        return q.sessions_count ? q.avg_hints : null;
      },
      bankSort.sortOrder,
    );
  }, [
    bankDomainFilter,
    bankKeyword,
    bankLevelFilter,
    bankSort,
    bankSourceFilter,
    bankStatusFilter,
    questionSets,
  ]);

  const handleToggleQuestionSet = async (q: KaratAdminQuestionSetItem) => {
    const nextStatus =
      q.verification_status === "verified" ? "disabled" : "verified";
    setUpdatingQsetId(q.id);
    try {
      const res = await customFetch(
        `/api/admin/karat/question-sets/${q.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verification_status: nextStatus }),
        },
        true
      );
      const payload = await res.json();
      if (!res.ok || (payload?.code && payload.code !== 200)) {
        toast.error(payload?.message || payload?.error || "更新状态失败");
        return;
      }
      toast.success(
        nextStatus === "disabled" ? "已禁用该题组" : "已重新启用该题组"
      );
      await loadQuestionBank();
    } catch {
      toast.error("更新题组状态异常");
    } finally {
      setUpdatingQsetId(null);
    }
  };

  const handleRefreshAll = () => {
    setRefreshKey((version) => version + 1);
    if (mainTab === "bank") void loadQuestionBank();
  };

  const myTeam = filterOptions?.spms.find((spm) => spm.user_id === currentAdminId);
  const sessionFilters = [
    domainFilter,
    langFilter,
    phaseFilter,
    recFilter,
    modeFilter,
    redoFilter,
    anomalyOnly,
    bannedOnly,
    spmFilter !== defaultSpmFilter ? spmFilter : "",
    departmentFilter !== "all" ? departmentFilter : "",
  ];
  const bankFilters = [
    bankDomainFilter, bankLevelFilter, bankSourceFilter, bankStatusFilter,
  ];

  return (
    <div className="karat-insights space-y-4 md:space-y-6">
      <PageHeading
        title="Karat 模拟考洞察"
        description="按直属上级和部门查看备考进度、完考率与重考提分，回放场次并维护考生资料。"
        icon={Headphones}
      >
        <div className="flex items-center gap-2 max-md:w-full">
          <button
            type="button"
            onClick={() => setEditingProfileUserId(currentAdminId)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 sm:px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="编辑我的 Karat 名片"
            title="编辑自己的 Karat 档案"
          >
            <UserCog size={15} className="text-teal-600" />
            <span className="hidden max-w-48 truncate sm:inline">
              {filterOptions?.current_admin?.real_name
                ? `我的名片：${filterOptions.current_admin.real_name}`
                : isKaratAdmin ? "设置我的 SPM 名片" : "我的名片"}
            </span>
            <span className="hidden min-[370px]:inline sm:hidden">名片</span>
          </button>
          {/* Timeframe Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm max-md:flex-1 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                { key: 7, label: "近 7 天" },
                { key: 30, label: "近 30 天" },
                { key: "all", label: "全部" },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.key)}
                type="button"
                aria-pressed={days === opt.key}
                onClick={() => {
                  setDays(opt.key);
                  setPage(1);
                }}
                className={`rounded-lg px-1 py-2 whitespace-nowrap font-medium transition max-md:flex-1 md:px-3 md:py-1.5 ${
                  days === opt.key
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefreshAll}
            aria-label="刷新数据"
            disabled={loadingOverview || loadingSessions || loadingBank}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2 sm:px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              size={15}
              className={
                loadingOverview || loadingSessions || loadingBank
                  ? "animate-spin"
                  : ""
              }
            />
            <span className="hidden sm:inline">刷新数据</span>
          </button>
        </div>
      </PageHeading>

      {mainTab !== "bank" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 max-sm:w-full">
            <span className="hidden font-semibold text-slate-600 xl:inline dark:text-slate-300">
              考生范围：
            </span>
            <div className="inline-flex max-w-full rounded-xl max-sm:w-full border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { key: "mine", label: "我的考生" },
                  { key: "all", label: "全部考生" },
                  { key: "unassigned", label: "未关联 SPM" },
                ] as const
              ).map((opt) => {
                const active = spmFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    aria-pressed={active}
                    type="button"
                    onClick={() => {
                      setSpmFilter(opt.key);
                      setPage(1);
                    }}
                    className={`flex-1 rounded-lg px-1.5 py-2 text-sm font-medium whitespace-nowrap transition sm:px-3 ${
                      active
                        ? "bg-teal-700 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="按指定 SPM 筛选"
              value={
                ["mine", "all", "unassigned"].includes(spmFilter) ? "" : spmFilter
              }
              onChange={(e) => {
                setSpmFilter(e.target.value || "all");
                setPage(1);
              }}
              className="h-10 min-w-0 max-w-full flex-1 truncate rounded-xl sm:max-w-64 sm:flex-auto border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">按指定 SPM 查看团队</option>
              {(filterOptions?.spms || []).map((spm) => (
                <option key={spm.user_id} value={String(spm.user_id)}>
                  {spm.display_name}（{spm.subordinate_count} 名考生）
                </option>
              ))}
            </select>
          </div>

          <div className="flex min-w-0 max-w-full items-center gap-2 max-sm:w-full">
            <Building2 size={16} className="hidden text-slate-400 sm:block" />
            <select
              aria-label="按部门或公司筛选"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 max-w-full flex-1 truncate rounded-xl sm:max-w-64 sm:flex-auto border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="all">全部公司 / 部门</option>
              {(filterOptions?.departments || []).map((dept) => (
                <option key={dept.id} value={String(dept.id)}>
                  {dept.name}（{dept.member_count} 人）
                  {!dept.is_active ? " [停用]" : ""}
                </option>
              ))}
              <option value="none">未填部门</option>
            </select>

            {isSuperuser && (
              <Link
                href="/cms/karat-departments"
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-teal-700 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
              >
                管理部门
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Primary View Switcher */}
      <div className="grid grid-cols-3 items-center border-b border-slate-200 md:flex md:flex-wrap md:gap-2 dark:border-slate-800">
        {[
          { id: "overview", label: "运营洞察与体验诊断", short: "概览", icon: Activity },
          {
            id: "sessions",
            label: `场次明细与现场还原 (${overview?.total_sessions ?? 0})`,
            short: "场次明细",
            icon: MessageSquareText,
          },
          {
            id: "bank",
            label: "题库健康度与管理",
            short: "题库管理",
            icon: BookOpen,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMainTab(t.id as typeof mainTab)}
            aria-pressed={mainTab === t.id}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 text-sm font-semibold transition md:px-2 xl:px-4 ${
              mainTab === t.id
                ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <t.icon size={16} />
            <span className="hidden md:inline">{t.label}</span>
            <span className="md:hidden">{t.short}</span>
          </button>
        ))}
        <div className="order-first col-span-3 mb-1 grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2 md:order-last md:mb-0 md:ml-auto md:flex md:items-center md:gap-2">
          <KaratExamBanAuditDrawer
            bannedCount={filterOptions?.banned_users_count}
            refreshKey={refreshKey}
            onManageUser={setBanningUserId}
          />
          <KaratQuotaRequests refreshKey={refreshKey} />
        </div>
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: OVERVIEW & UX DIAGNOSTICS                                      */}
      {/* ===================================================================== */}
      {mainTab === "overview" && (
        <>
          {loadingOverview ? (
            <div className="flex h-64 items-center justify-center gap-3 text-sm text-slate-500">
              <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
              正在汇总 Karat 模拟考全维度指标...
            </div>
          ) : overview ? (
            <div className="space-y-6">
              {spmFilter === "mine" && myTeam?.subordinate_count === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-600/20 bg-teal-500/5 p-4 text-sm">
                  <p>还没有考生关联您。找到考生后，打开“资料”，选择“设为我的考生”并保存。</p>
                  <button
                    type="button"
                    className="rounded-lg bg-teal-700 px-3 py-2 font-semibold text-white hover:bg-teal-800"
                    onClick={() => {
                      resetSessionFilters("all");
                      setDays("all");
                      setMainTab("sessions");
                    }}
                  >
                    查找全部考生
                  </button>
                </div>
              )}
              {/* 6 North-Star KPI Cards */}
              <div className="karat-kpis grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-4 2xl:grid-cols-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      总场次 / 备考人数
                    </span>
                    <Users size={17} />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {formatNumber(overview.total_sessions)}
                    <span className="ml-1.5 text-sm font-medium text-slate-400">
                      / {overview.unique_users} 人
                    </span>
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    进行中 {overview.active_sessions} · 放弃{" "}
                    {overview.abandoned_sessions}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      完考转化率
                    </span>
                    <CheckCircle2 size={17} className="text-emerald-500" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {overview.completion_rate}%
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    完成评级 {overview.completed_sessions} 场
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      平均分 / 达标率
                    </span>
                    <Award size={17} className="text-sky-500" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {overview.avg_score != null ? overview.avg_score : "—"}
                    <span className="ml-1.5 text-sm font-medium text-sky-600 dark:text-sky-400">
                      {overview.pass_rate}% 达标
                    </span>
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Fast Track + Invite 占比
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      Redo 复考提分
                    </span>
                    <TrendingUp size={17} className="text-violet-500" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
                    {overview.redo_avg_delta != null
                      ? `${overview.redo_avg_delta >= 0 ? "+" : ""}${overview.redo_avg_delta} 分`
                      : "—"}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Redo {overview.redo_sessions} 场（{overview.redo_rate}%）
                  </p>
                </div>

                <div
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  title={
                    overview.latency_is_legacy
                      ? "当前时间窗口内均为历史旧口径数据（统计了 STT 转写 + AI 多句全量 TTS 合成完的总耗时）。产生新考场次后将自动切换为 AI 首句首响延迟（TTFA）统计。"
                      : "统计用户说完话（STT 转写完成）后，到 AI 面试官首句语音/文本返回给浏览器的真实首响延迟（TTFA）。"
                  }
                >
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      {overview.latency_is_legacy
                        ? "整轮耗时 (历史旧口径)"
                        : "AI 语音首响延迟"}
                    </span>
                    <Gauge size={17} className="text-amber-500" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {overview.avg_latency_ms != null
                      ? `${(overview.avg_latency_ms / 1000).toFixed(1)}s`
                      : "—"}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    P95：
                    {overview.p95_latency_ms != null
                      ? `${(overview.p95_latency_ms / 1000).toFixed(1)}s`
                      : "—"}
                    {overview.latency_is_legacy ? " · 新场次按首响计" : ""}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      私教复盘 & Token
                    </span>
                    <Bot size={17} className="text-teal-500" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {overview.debrief_adoption_rate}%
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500">
                    场均 {formatNumber(overview.avg_tokens_per_session)} tok
                  </p>
                </div>
              </div>

              {/* Experience Friction & Anomaly Alert Strip */}
              <section className="rounded-2xl border border-amber-500/30 bg-amber-50/50 p-4 dark:border-amber-500/25 dark:bg-amber-950/15">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                    <AlertTriangle size={17} />
                    体验摩擦与异常信号（点击可直达排查）
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ phase: "STALLED" })}
                      className="rounded-lg border border-amber-500/30 bg-white px-3 py-1.5 font-medium hover:bg-amber-100/60 dark:bg-slate-900 dark:hover:bg-amber-950/40"
                    >
                      疑似停滞（&gt;90m）：
                      <strong className="ml-1 text-rose-600 dark:text-rose-400">
                        {overview.stalled_sessions}
                      </strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ anomaly: true })}
                      className="rounded-lg border border-amber-500/30 bg-white px-3 py-1.5 font-medium hover:bg-amber-100/60 dark:bg-slate-900 dark:hover:bg-amber-950/40"
                    >
                      含 AI 辅助作答：
                      <strong className="ml-1 text-amber-700 dark:text-amber-300">
                        {overview.ai_assisted_sessions ?? 0}
                      </strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ anomaly: true })}
                      className="rounded-lg border border-rose-500/30 bg-white px-3 py-1.5 font-medium hover:bg-rose-100/50 dark:bg-slate-900 dark:hover:bg-rose-950/40"
                    >
                      外部切屏/粘贴风险：
                      <strong className="ml-1 text-rose-600 dark:text-rose-400">
                        {overview.external_integrity_alert_sessions ?? 0}
                      </strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ anomaly: true })}
                      className="rounded-lg border border-amber-500/30 bg-white px-3 py-1.5 font-medium hover:bg-amber-100/60 dark:bg-slate-900 dark:hover:bg-amber-950/40"
                    >
                      高首响延迟（≥5s）：
                      <strong className="ml-1 text-amber-700 dark:text-amber-300">
                        {overview.high_latency_sessions}
                      </strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ anomaly: true })}
                      className="rounded-lg border border-amber-500/30 bg-white px-3 py-1.5 font-medium hover:bg-amber-100/60 dark:bg-slate-900 dark:hover:bg-amber-950/40"
                    >
                      高 Hint（≥3 次）：
                      <strong className="ml-1">
                        {overview.high_hint_sessions}
                      </strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToFilteredSessions({ anomaly: true })}
                      className="rounded-lg border border-amber-500/30 bg-white px-3 py-1.5 font-medium hover:bg-amber-100/60 dark:bg-slate-900 dark:hover:bg-amber-950/40"
                    >
                      进编程未运行代码：
                      <strong className="ml-1">
                        {overview.zero_code_run_coding_sessions}
                      </strong>
                    </button>
                    <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-900">
                      任务失败：评估 {overview.failed_eval_tasks} · 出题{" "}
                      {overview.failed_gen_tasks}
                    </span>
                  </div>
                </div>
              </section>

              {/* Row 2: Phase Progression Funnel + 5-Axis Team Skill Profile */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold">
                      环节推进转化漏斗（定位最大流失点）
                    </h2>
                    <span className="text-sm text-slate-400">
                      占总开考场次比例
                    </span>
                  </div>
                  <div className="space-y-3">
                    {overview.funnel.map((step) => (
                      <div key={step.key} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {step.label}
                          </span>
                          <span className="font-mono text-slate-500">
                            <strong className="text-slate-900 dark:text-white">
                              {step.count}
                            </strong>{" "}
                            场 · {step.rate}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all"
                            style={{ width: `${Math.min(100, step.rate)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold">
                      全员五维能力均分（1.0–4.0）
                    </h2>
                    <span className="text-sm text-slate-400">定位团队共性短板</span>
                  </div>
                  {Object.keys(overview.dimension_averages).length === 0 ? (
                    <p className="py-12 text-center text-sm text-slate-400">
                      暂无已评级场次数据
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      {Object.entries(DIM_LABELS).map(([k, label]) => {
                        const val = overview.dimension_averages[k] ?? 0;
                        const pct = Math.min(100, (val / 4) * 100);
                        const color =
                          val >= 3.2
                            ? "bg-emerald-500"
                            : val >= 2.5
                              ? "bg-sky-500"
                              : "bg-amber-500";
                        return (
                          <div key={k} className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium">{label}</span>
                              <span className="font-mono font-bold">
                                {val.toFixed(2)} / 4.0
                              </span>
                            </div>
                            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${color}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Mode, Language & Coding Style Mix */}
                  <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                    <div className="space-y-1.5 text-sm">
                      <p className="font-semibold text-slate-500">
                        中文 vs 英文模拟
                      </p>
                      {overview.interview_language_breakdown.map((b) => (
                        <div
                          key={b.key}
                          className="flex items-center justify-between"
                        >
                          <span>{b.label}</span>
                          <span className="font-mono font-semibold">
                            {b.count} ({b.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1.5 text-sm">
                      <p className="font-semibold text-slate-500">
                        训练 vs 全真模式
                      </p>
                      {overview.mode_breakdown.map((b) => (
                        <div
                          key={b.key}
                          className="flex items-center justify-between"
                        >
                          <span>{b.label.split(" ")[0]}</span>
                          <span className="font-mono font-semibold">
                            {b.count} ({b.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1.5 text-sm">
                      <p className="font-semibold text-slate-500">
                        代码题型分布
                      </p>
                      {(overview.coding_style_breakdown ?? []).map((b) => (
                        <div
                          key={b.key}
                          className="flex items-center justify-between"
                        >
                          <span>{b.label.split(" ")[0]}</span>
                          <span className="font-mono font-semibold">
                            {b.count} ({b.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              </div>

              {/* Row 3: Daily Activity Trend + Domain Comparison */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold">每日模考活跃趋势</h2>
                    <div className="flex items-center gap-3 text-sm text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                        开考
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
                        完考
                      </span>
                    </div>
                  </div>
                  <KaratDailyTrendChart data={overview.daily_trend} />
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold">
                      6 大岗位方向使用与表现
                    </h2>
                    <span className="text-sm text-slate-400">
                      点击方向可筛查场次
                    </span>
                  </div>
                  <KaratTable
                    cards={cards}
                    variant="domains"
                    label="岗位方向"
                    sort={domainSort}
                    fields={{ sessions: "场次", completion_rate: "完考率", avg_score: "均分", avg_hints: "均 Hint" }}
                    onSort={setDomainSort}
                    header={
                      <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                        <tr>
                          <th className="pb-2.5 font-medium">岗位方向</th>
                          <TableHeaderCell
                            label="场次"
                            align="right"
                            className="pb-2.5 font-medium"
                            sortKey="sessions"
                            activeSortBy={domainSort.sortBy}
                            activeSortOrder={domainSort.sortOrder}
                            defaultSortOrder="desc"
                            onSort={(key, order) =>
                              setDomainSort((prev) =>
                                toggleSortState(
                                  prev,
                                  key as "sessions",
                                  order as SortOrder,
                                ),
                              )
                            }
                          />
                          <TableHeaderCell
                            label="完考率"
                            align="right"
                            className="pb-2.5 font-medium"
                            sortKey="completion_rate"
                            activeSortBy={domainSort.sortBy}
                            activeSortOrder={domainSort.sortOrder}
                            defaultSortOrder="desc"
                            onSort={(key, order) =>
                              setDomainSort((prev) =>
                                toggleSortState(
                                  prev,
                                  key as "completion_rate",
                                  order as SortOrder,
                                ),
                              )
                            }
                          />
                          <TableHeaderCell
                            label="均分"
                            align="right"
                            className="pb-2.5 font-medium"
                            sortKey="avg_score"
                            activeSortBy={domainSort.sortBy}
                            activeSortOrder={domainSort.sortOrder}
                            defaultSortOrder="desc"
                            onSort={(key, order) =>
                              setDomainSort((prev) =>
                                toggleSortState(
                                  prev,
                                  key as "avg_score",
                                  order as SortOrder,
                                ),
                              )
                            }
                          />
                          <TableHeaderCell
                            label="均 Hint"
                            align="right"
                            className="pb-2.5 font-medium"
                            sortKey="avg_hints"
                            activeSortBy={domainSort.sortBy}
                            activeSortOrder={domainSort.sortOrder}
                            defaultSortOrder="desc"
                            onSort={(key, order) =>
                              setDomainSort((prev) =>
                                toggleSortState(
                                  prev,
                                  key as "avg_hints",
                                  order as SortOrder,
                                ),
                              )
                            }
                          />
                        </tr>
                      </thead>
                    }
                  >
                    {sortedDomainStats.map((ds) => (
                      <Row
                        key={ds.domain}
                        onClick={() =>
                          ds.sessions > 0 &&
                          jumpToFilteredSessions({ domain: ds.domain })
                        }
                        className={
                          ds.sessions > 0
                            ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            : "opacity-55"
                        }
                      >
                        <Cell data-wide className="py-2.5 font-medium">
                          {DOMAIN_LABELS[ds.domain] || ds.domain}
                        </Cell>
                        <Cell data-label="场次" className="py-2.5 text-right font-mono">
                          {ds.sessions}
                        </Cell>
                        <Cell data-label="完考率" className="py-2.5 text-right font-mono">
                          {ds.sessions ? `${ds.completion_rate}%` : "—"}
                        </Cell>
                        <Cell data-label="均分" className="py-2.5 text-right font-mono font-semibold">
                          {ds.avg_score != null ? ds.avg_score : "—"}
                        </Cell>
                        <Cell data-label="均 Hint" className="py-2.5 text-right font-mono">
                          {ds.sessions ? ds.avg_hints : "—"}
                        </Cell>
                      </Row>
                    ))}
                  </KaratTable>
                </section>
              </div>

              {/* Row 4: Top Active Learners + Recent AI Debrief Coach User Questions (VOC Radar) */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold">
                      高频备考学员与成长追踪
                    </h2>
                    <span className="text-sm text-slate-400">
                      Top 10<span className="hidden md:inline"> · 点击列标题可切换排序</span>
                    </span>
                  </div>
                  {overview.top_learners.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-400">
                      暂无活跃学员记录
                    </p>
                  ) : (
                    <KaratTable
                      cards={cards}
                      variant="learners"
                      label="活跃学员"
                      sort={learnerSort}
                      fields={{ total_sessions: "场次", best_score: "最高分", score_lift: "首末涨分", debrief_questions: "私教追问" }}
                      onSort={setLearnerSort}
                      header={
                        <thead className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                          <tr>
                            <th className="pb-2.5 font-medium">学员</th>
                            <TableHeaderCell
                              label="场次(中/英)"
                              align="right"
                              className="pb-2.5 font-medium"
                              sortKey="total_sessions"
                              activeSortBy={learnerSort.sortBy}
                              activeSortOrder={learnerSort.sortOrder}
                              defaultSortOrder="desc"
                              onSort={(key, order) =>
                                setLearnerSort((prev) =>
                                  toggleSortState(
                                    prev,
                                    key as "total_sessions",
                                    order as SortOrder,
                                  ),
                                )
                              }
                            />
                            <TableHeaderCell
                              label="最高分"
                              align="right"
                              className="pb-2.5 font-medium"
                              sortKey="best_score"
                              activeSortBy={learnerSort.sortBy}
                              activeSortOrder={learnerSort.sortOrder}
                              defaultSortOrder="desc"
                              onSort={(key, order) =>
                                setLearnerSort((prev) =>
                                  toggleSortState(
                                    prev,
                                    key as "best_score",
                                    order as SortOrder,
                                  ),
                                )
                              }
                            />
                            <TableHeaderCell
                              label="首→末涨分"
                              align="right"
                              className="pb-2.5 font-medium"
                              sortKey="score_lift"
                              activeSortBy={learnerSort.sortBy}
                              activeSortOrder={learnerSort.sortOrder}
                              defaultSortOrder="desc"
                              onSort={(key, order) =>
                                setLearnerSort((prev) =>
                                  toggleSortState(
                                    prev,
                                    key as "score_lift",
                                    order as SortOrder,
                                  ),
                                )
                              }
                            />
                            <TableHeaderCell
                              label="私教追问"
                              align="right"
                              className="pb-2.5 font-medium"
                              sortKey="debrief_questions"
                              activeSortBy={learnerSort.sortBy}
                              activeSortOrder={learnerSort.sortOrder}
                              defaultSortOrder="desc"
                              onSort={(key, order) =>
                                setLearnerSort((prev) =>
                                  toggleSortState(
                                    prev,
                                    key as "debrief_questions",
                                    order as SortOrder,
                                  ),
                                )
                              }
                            />
                          </tr>
                        </thead>
                      }
                    >
                      {sortedTopLearners.map((u) => (
                        <Row key={u.user_id}>
                          <Cell data-wide className="py-2.5">
                            <LearnerIdentity
                              learner={u}
                              currentAdminId={currentAdminId}
                              onEdit={setEditingProfileUserId}
                              onManageBan={setBanningUserId}
                            />
                          </Cell>
                          <Cell data-label="场次 (中/英)" className="py-2.5 text-right font-mono">
                            {u.total_sessions} ({u.zh_sessions}/
                            {u.en_sessions})
                          </Cell>
                          <Cell data-label="最高分" className="py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {u.best_score != null ? u.best_score : "—"}
                          </Cell>
                          <Cell data-label="首末涨分" className="py-2.5 text-right font-mono font-semibold">
                            {u.score_lift != null ? (
                              <span
                                className={
                                  u.score_lift >= 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-500"
                                }
                              >
                                {u.score_lift >= 0 ? "+" : ""}
                                {u.score_lift}
                              </span>
                            ) : (
                              "—"
                            )}
                          </Cell>
                          <Cell data-label="私教追问" className="py-2.5 text-right font-mono">
                            {u.debrief_questions}
                          </Cell>
                        </Row>
                      ))}
                    </KaratTable>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-bold">
                      <Sparkles size={16} className="text-teal-600" />
                      用户高频复盘追问雷达
                    </h2>
                    <span className="text-sm text-slate-400">
                      共 {overview.debrief_chat_messages_total} 条追问
                    </span>
                  </div>
                  {overview.recent_coach_questions.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-400">
                      暂未收到用户对 AI 复盘私教的追问记录
                    </p>
                  ) : (
                    <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                      {overview.recent_coach_questions.map((q, idx) => (
                        <button
                          key={`${q.session_uid}-${idx}`}
                          type="button"
                          onClick={() => void openSessionInspector(q.session_uid)}
                          className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-teal-400 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-teal-600 dark:hover:bg-slate-800/40"
                        >
                          <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {q.real_name || q.username}
                              {q.employee_id ? ` (${q.employee_id})` : ""}
                              {q.department_name ? ` · ${q.department_name}` : ""}{" "}
                              · {DOMAIN_LABELS[q.domain] || q.domain}
                            </span>
                            <span className="text-teal-600 dark:text-teal-400">
                              回放 →
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {[`SPM：${q.spm_display_name || "未关联"}`, q.phone, q.email].filter(Boolean).join(" · ")}
                          </p>
                          <p className="mt-1.5 line-clamp-2 text-sm text-slate-700 dark:text-slate-300">
                            “{q.question}”
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: SESSIONS EXPLORER & REPLAY                                     */}
      {/* ===================================================================== */}
      {mainTab === "sessions" && (
        <div className="space-y-4">
          {/* Multi-Filter Toolbar */}
          <KaratFilters
            search={keyword}
            onSearch={(value) => {
              setKeyword(value);
              setPage(1);
            }}
            placeholder="搜姓名、工号、手机、SPM、邮箱或题目"
            active={sessionFilters.filter(Boolean).length}
          >
            <select
              aria-label="岗位方向"
              value={domainFilter}
              onChange={(e) => {
                setDomainFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部岗位方向</option>
              {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              aria-label="面试语言"
              value={langFilter}
              onChange={(e) => {
                setLangFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部语言</option>
              <option value="zh">全中文模拟</option>
              <option value="en">全英文模拟</option>
            </select>

            <select
              aria-label="考试阶段"
              value={phaseFilter}
              onChange={(e) => {
                setPhaseFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部阶段</option>
              <option value="COMPLETED">已完成 (COMPLETED)</option>
              <option value="STALLED">疑似停滞 (&gt;90m)</option>
              <option value="DISCUSSION">技术问答 (DISCUSSION)</option>
              <option value="CODING_P1">编程 P1</option>
              <option value="CODING_P2">编程 P2</option>
              <option value="CODING_P3">编程 P3</option>
              <option value="ABANDONED">已放弃</option>
            </select>

            <select
              aria-label="评级"
              value={recFilter}
              onChange={(e) => {
                setRecFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部评级</option>
              <option value="Fast Track">Fast Track</option>
              <option value="Invite to Next Round">Invite to Next Round</option>
              <option value="Requires Further Review">
                Requires Further Review
              </option>
              <option value="Do Not Pursue">Do Not Pursue</option>
            </select>

            <select
              aria-label="模考模式"
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部模式</option>
              <option value="practice">备考训练 (Practice)</option>
              <option value="exam">全真无字幕 (Exam)</option>
            </select>

            <select
              aria-label="考次"
              value={redoFilter}
              onChange={(e) => {
                setRedoFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部考次</option>
              <option value="true">仅 Redo 复考</option>
              <option value="false">仅首次开考</option>
            </select>

            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 font-medium dark:border-slate-700 dark:bg-slate-800">
              <input
                type="checkbox"
                checked={anomalyOnly}
                onChange={(e) => {
                  setAnomalyOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-teal-600"
              />
              <Filter size={14} className="text-amber-500" />
              仅看异常/摩擦场次
            </label>

            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 font-medium dark:border-slate-700 dark:bg-slate-800">
              <input
                type="checkbox"
                checked={bannedOnly}
                onChange={(e) => {
                  setBannedOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-rose-600"
              />
              <Ban size={14} className="text-rose-500" />
              仅看已禁考考生
            </label>

            <button
              type="button"
              onClick={() => resetSessionFilters()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw size={14} />
              重置
            </button>
          </KaratFilters>

          {/* Sessions Table */}
          <div
            ref={sessionsPanel}
            className={`scroll-mt-20 ${panelClass} ${loadingSessions && !cards ? "min-h-[calc(100dvh-4rem)]" : ""}`}
          >
            {loadingSessions ? (
              <div className="flex h-52 items-center justify-center gap-2 text-sm text-slate-500">
                <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
                正在加载场次列表...
              </div>
            ) : (
              <>
                <KaratTable
                  cards={cards}
                  variant="sessions"
                  label="场次明细"
                  sort={sessionSort}
                  fields={{
                    created_at: "创建时间",
                    username: "用户",
                    unlocked_part: "解锁进度",
                    overall_score: "得分",
                    avg_latency_ms: "平均延迟",
                    friction_count: "摩擦标记数量",
                  }}
                  ascendingFields={["username"]}
                  onSort={(next) => {
                    setPage(1);
                    setSessionSort(next);
                  }}
                  resetKey={JSON.stringify([page, days, keyword, ...sessionFilters])}
                  header={
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
                      <tr>
                        <TableHeaderCell
                          label="用户"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="username"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="asc"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(prev, key as "username", order),
                            );
                          }}
                        />
                        <TableHeaderCell
                          label="题目 & 配置"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          filterActive={Boolean(
                            domainFilter || langFilter || modeFilter || redoFilter,
                          )}
                          filterTitle="筛选题目与考试配置"
                          onClearFilter={() => {
                            setPage(1);
                            setDomainFilter("");
                            setLangFilter("");
                            setModeFilter("");
                            setRedoFilter("");
                          }}
                          renderFilter={() => (
                            <div className="space-y-2.5">
                              <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>岗位方向</span>
                                <select
                                  value={domainFilter}
                                  onChange={(e) => {
                                    setDomainFilter(e.target.value);
                                    setPage(1);
                                  }}
                                  className={popoverInputClassName}
                                >
                                  <option value="">全部岗位方向</option>
                                  {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>
                                      {v}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>面试语言</span>
                                <select
                                  value={langFilter}
                                  onChange={(e) => {
                                    setLangFilter(e.target.value);
                                    setPage(1);
                                  }}
                                  className={popoverInputClassName}
                                >
                                  <option value="">全部语言</option>
                                  <option value="zh">全中文模拟</option>
                                  <option value="en">全英文模拟</option>
                                </select>
                              </label>
                              <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>模考模式</span>
                                <select
                                  value={modeFilter}
                                  onChange={(e) => {
                                    setModeFilter(e.target.value);
                                    setPage(1);
                                  }}
                                  className={popoverInputClassName}
                                >
                                  <option value="">全部模式</option>
                                  <option value="practice">备考训练 (Practice)</option>
                                  <option value="exam">全真无字幕 (Exam)</option>
                                </select>
                              </label>
                              <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>复考类型</span>
                                <select
                                  value={redoFilter}
                                  onChange={(e) => {
                                    setRedoFilter(
                                      e.target.value as "" | "true" | "false",
                                    );
                                    setPage(1);
                                  }}
                                  className={popoverInputClassName}
                                >
                                  <option value="">全部考次</option>
                                  <option value="true">仅 Redo 复考</option>
                                  <option value="false">仅首次开考</option>
                                </select>
                              </label>
                            </div>
                          )}
                        />
                        <TableHeaderCell
                          label="阶段 / 进度"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="unlocked_part"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="desc"
                          sortTooltip="按解锁 Part 进度与耗时排序"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(
                                prev,
                                key as "unlocked_part",
                                order,
                              ),
                            );
                          }}
                          filterActive={Boolean(phaseFilter)}
                          filterTitle="筛选考试阶段"
                          onClearFilter={() => {
                            setPage(1);
                            setPhaseFilter("");
                          }}
                          renderFilter={(close) => (
                            <ColumnFilterOptionList
                              value={phaseFilter}
                              options={[
                                { value: "", label: "全部阶段" },
                                { value: "COMPLETED", label: "已完成 (COMPLETED)" },
                                { value: "STALLED", label: "疑似停滞 (>90m)" },
                                { value: "DISCUSSION", label: "技术问答 (DISCUSSION)" },
                                { value: "CODING_P1", label: "编程 P1" },
                                { value: "CODING_P2", label: "编程 P2" },
                                { value: "CODING_P3", label: "编程 P3" },
                                { value: "ABANDONED", label: "已放弃" },
                              ]}
                              onChange={(next) => {
                                setPhaseFilter(next);
                                setPage(1);
                              }}
                              onClose={close}
                            />
                          )}
                        />
                        <TableHeaderCell
                          label="评级 & 得分"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="overall_score"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="desc"
                          sortTooltip="按总得分排序（未评级排在最后）"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(
                                prev,
                                key as "overall_score",
                                order,
                              ),
                            );
                          }}
                          filterActive={Boolean(recFilter)}
                          filterTitle="筛选评级结果"
                          onClearFilter={() => {
                            setPage(1);
                            setRecFilter("");
                          }}
                          renderFilter={(close) => (
                            <ColumnFilterOptionList
                              value={recFilter}
                              options={[
                                { value: "", label: "全部评级" },
                                { value: "Fast Track", label: "Fast Track" },
                                {
                                  value: "Invite to Next Round",
                                  label: "Invite to Next Round",
                                },
                                {
                                  value: "Requires Further Review",
                                  label: "Requires Further Review",
                                },
                                {
                                  value: "Do Not Pursue",
                                  label: "Do Not Pursue",
                                },
                              ]}
                              onChange={(next) => {
                                setRecFilter(next);
                                setPage(1);
                              }}
                              onClose={close}
                            />
                          )}
                        />
                        <TableHeaderCell
                          label="体验指标（延迟/轮次/沙箱）"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="avg_latency_ms"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="desc"
                          sortTooltip="按平均 AI 响应延迟排序"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(
                                prev,
                                key as "avg_latency_ms",
                                order,
                              ),
                            );
                          }}
                        />
                        <TableHeaderCell
                          label="摩擦标记"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="friction_count"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="desc"
                          sortTooltip="按摩擦标记数量排序"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(
                                prev,
                                key as "friction_count",
                                order,
                              ),
                            );
                          }}
                          filterActive={anomalyOnly}
                          filterTitle="筛选异常场次"
                          onClearFilter={() => {
                            setPage(1);
                            setAnomalyOnly(false);
                          }}
                          renderFilter={() => (
                            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={anomalyOnly}
                                onChange={(e) => {
                                  setAnomalyOnly(e.target.checked);
                                  setPage(1);
                                }}
                                className="h-4 w-4 accent-teal-600"
                              />
                              仅看包含异常/摩擦标记的场次
                            </label>
                          )}
                        />
                        <TableHeaderCell
                          label="时间"
                          className="whitespace-nowrap px-4 py-3 font-semibold"
                          sortKey="created_at"
                          activeSortBy={sessionSort.sortBy}
                          activeSortOrder={sessionSort.sortOrder}
                          defaultSortOrder="desc"
                          onSort={(key, order) => {
                            setPage(1);
                            setSessionSort((prev) =>
                              toggleSortState(
                                prev,
                                key as "created_at",
                                order,
                              ),
                            );
                          }}
                        />
                        <th className="px-4 py-3 text-right font-semibold">
                          操作
                        </th>
                      </tr>
                    </thead>
                  }
                >
                  {!sessionsData || sessionsData.items.length === 0 ? (
                    <Row>
                      <Cell
                        colSpan={8}
                        className="py-16 text-center text-sm text-slate-400"
                      >
                        没有匹配筛选条件的 Karat 模拟考场次。
                      </Cell>
                    </Row>
                  ) : (
                    sessionsData.items.map((item: KaratAdminSessionItem) => (
                      <Row
                        key={item.session_uid}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <Cell data-wide className="px-4 py-3">
                          <LearnerIdentity
                            learner={item}
                            currentAdminId={currentAdminId}
                            onEdit={setEditingProfileUserId}
                            onManageBan={setBanningUserId}
                          />
                        </Cell>
                        <Cell data-wide className="px-4 py-3 md:max-w-72 md:min-w-64">
                          <div className="font-medium">
                            {item.question_title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
                            <span>
                              {DOMAIN_LABELS[item.domain] || item.domain}
                            </span>
                            <span>·</span>
                            <span className="uppercase">{item.language}</span>
                            <span>·</span>
                            <span>
                              {item.interview_language === "zh"
                                ? "中文"
                                : "EN"}
                            </span>
                            {item.coding_style === "debug_modify" && (
                              <span className="rounded bg-amber-500/15 px-1.5 font-medium text-amber-700 dark:text-amber-300">
                                排错改造
                              </span>
                            )}
                            {item.is_redo && (
                              <span className="rounded bg-violet-500/15 px-1.5 text-violet-600 dark:text-violet-300">
                                Redo
                              </span>
                            )}
                            {item.is_shared && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                                <Link2 size={12} />
                                已分享
                              </span>
                            )}
                          </div>
                        </Cell>
                        <Cell data-label="阶段 / 进度" className="px-4 py-3">
                          <div className="font-mono font-medium">
                            {item.phase}
                          </div>
                          <div className="text-sm text-slate-400">
                            Part {item.unlocked_part} ·{" "}
                            {fmtDurationMin(item.duration_used_seconds)}
                          </div>
                        </Cell>
                        <Cell data-label="评级 / 得分" className="px-4 py-3 md:min-w-44">
                          {item.karat_recommendation ? (
                            <div className="space-y-1">
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 font-semibold ${tierBadgeClass(
                                  item.karat_recommendation
                                )}`}
                              >
                                {item.karat_recommendation}
                              </span>
                              <div className="font-mono font-bold">
                                {item.overall_score} 分
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">未评级</span>
                          )}
                        </Cell>
                        <Cell data-label="体验指标" data-wide className="px-4 py-3 font-mono text-sm">
                          <div
                            title={
                              item.latency_is_legacy
                                ? "历史旧口径：统计了候选人 STT 转写 + AI 整段多句 TTS 全量合成完的总耗时（非首响延迟）"
                                : "AI 首句语音/字幕首响延迟（TTFA，不含后续句子后台并行合成耗时）"
                            }
                          >
                            {item.latency_is_legacy ? "整轮 " : "首响 "}
                            <span
                              className={
                                (item.avg_latency_ms || 0) >=
                                (item.latency_is_legacy ? 15000 : 5000)
                                  ? "font-bold text-rose-600 dark:text-rose-400"
                                  : item.latency_is_legacy
                                    ? "text-slate-500 dark:text-slate-400"
                                    : ""
                              }
                            >
                              {item.avg_latency_ms != null
                                ? `${item.avg_latency_ms}ms`
                                : "—"}
                            </span>
                          </div>
                          <div className="text-slate-500">
                            {item.turn_count} 轮 · 跑码 {item.code_run_count} ·
                            Hint {item.hint_count} · 私教{" "}
                            {item.debrief_question_count}
                          </div>
                        </Cell>
                        <Cell data-label="摩擦标记" data-wide className="px-4 py-3 md:min-w-44">
                          {item.friction_flags.length === 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                              独立正常
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {item.integrity_level === "low" && (
                                <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                                  含金量低
                                </span>
                              )}
                              {item.friction_flags.map((f) => {
                                const isAiAudit = f === "含AI辅助作答";
                                const isChain = f === "切屏+粘贴链路";
                                const isPaste = f === "外部粘贴";
                                const isAway = f === "频繁切屏";
                                const isCopy = f === "复制题干";
                                let label = f;
                                if (isAiAudit && (item.ai_assist_count ?? 0) > 0) {
                                  label = `AI辅助 ×${item.ai_assist_count}`;
                                } else if (isPaste && (item.external_paste_count ?? 0) > 0) {
                                  label = `外部粘贴 ×${item.external_paste_count}`;
                                } else if (isAway && (item.away_count ?? 0) > 0) {
                                  label = `切屏 ${item.away_count}次(${item.away_total_seconds ?? 0}s)`;
                                } else if (isCopy && (item.prompt_copy_count ?? 0) > 0) {
                                  label = `复制题干 ×${item.prompt_copy_count}`;
                                }
                                const cls = isChain
                                  ? "border border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold"
                                  : isAiAudit || isPaste || isAway || isCopy
                                    ? "border border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300";
                                return (
                                  <span
                                    key={f}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${cls}`}
                                  >
                                    {isAiAudit && <Bot size={13} />}
                                    {label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </Cell>
                        <Cell
                          data-wide
                          className={cards
                            ? "row-start-1 text-xs text-slate-500 dark:text-slate-400"
                            : "px-4 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400"}
                        >
                          <span className="inline-flex items-center gap-1">
                            <Clock size={13} />
                            {formatDateTime(item.created_at)}
                          </span>
                        </Cell>
                        <Cell data-wide className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {item.karat_recommendation && (
                              <>
                                <button
                                  type="button"
                                  disabled={shareBusyUid === item.session_uid}
                                  onClick={() =>
                                    void handleAdminEnableOrCopyShare(
                                      item.session_uid,
                                      item.share_token
                                    )
                                  }
                                  title={
                                    item.is_shared
                                      ? "复制该场次的只读分享链接"
                                      : "开启并复制该场次的只读分享链接"
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition disabled:opacity-40 ${
                                    item.is_shared
                                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                  }`}
                                >
                                  {shareBusyUid === item.session_uid ? (
                                    <LoaderCircle size={14} className="animate-spin" />
                                  ) : cards ? (
                                    item.is_shared ? "复制" : "分享"
                                  ) : (
                                    <Share2 size={14} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={exportBusyUid === item.session_uid}
                                  onClick={() =>
                                    void handleAdminExportReport(
                                      item.session_uid,
                                      "pdf",
                                      item
                                    )
                                  }
                                  title="导出 PDF / 打印完整评估报告"
                                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  {exportBusyUid === item.session_uid ? (
                                    <LoaderCircle size={14} className="animate-spin" />
                                  ) : (
                                    cards ? "PDF" : <Printer size={14} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={exportBusyUid === item.session_uid}
                                  onClick={() =>
                                    void handleAdminExportReport(
                                      item.session_uid,
                                      "md",
                                      item
                                    )
                                  }
                                  title="导出 Markdown (.md) 评估报告"
                                  className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  {cards ? "MD" : <Download size={14} />}
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void openSessionInspector(item.session_uid)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 font-medium text-white hover:bg-teal-500"
                            >
                              <Eye size={14} />
                              回放
                            </button>
                          </div>
                        </Cell>
                      </Row>
                    ))
                  )}
                </KaratTable>

                {/* Pagination */}
                {sessionsData && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-slate-200 py-3 text-sm md:border-t md:px-4 dark:border-slate-800">
                    <span className="text-slate-500">
                      共 {sessionsData.pagination.total} 场 · 第{" "}
                      {sessionsData.pagination.page} /{" "}
                      {sessionsData.pagination.total_pages} 页
                    </span>
                    <div className="flex items-center gap-2 max-md:w-full max-md:[&>button]:h-11 max-md:[&>button]:flex-1">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => changePage(page - 1)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
                      >
                        上一页
                      </button>
                      <button
                        type="button"
                        disabled={page >= sessionsData.pagination.total_pages}
                        onClick={() => changePage(page + 1)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: QUESTION BANK ANALYTICS & STATUS CONTROL                       */}
      {/* ===================================================================== */}
      {mainTab === "bank" && (
        <div className="space-y-4">
          <KaratBankMaintenance
            bank={loadingBank ? null : questionSets}
            onRefresh={loadQuestionBank}
            domains={DOMAIN_LABELS}
          />
          <KaratFilters
            search={bankKeyword}
            onSearch={setBankKeyword}
            placeholder="搜索题组、#编号、Slug 或创建者"
            active={bankFilters.filter(Boolean).length}
            summary={
              <span className="ml-auto text-xs text-slate-500 max-md:w-full max-md:text-right dark:text-slate-400">
                显示 {filteredQuestionSets.length} / {questionSets.length} 套题组
              </span>
            }
          >
            <select
              aria-label="题组方向"
              value={bankDomainFilter}
              onChange={(e) => setBankDomainFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部方向</option>
              {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              aria-label="职级"
              value={bankLevelFilter}
              onChange={(e) => setBankLevelFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部职级</option>
              {availableBankLevels.map((lv) => (
                <option key={lv} value={lv}>
                  {lv.toUpperCase()}
                </option>
              ))}
            </select>

            <select
              aria-label="来源"
              value={bankSourceFilter}
              onChange={(e) =>
                setBankSourceFilter(e.target.value as "" | "seeded" | "custom")
              }
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部来源</option>
              <option value="seeded">内置双语题库</option>
              <option value="custom">AI 定制</option>
            </select>

            <select
              aria-label="题组状态"
              value={bankStatusFilter}
              onChange={(e) => setBankStatusFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">全部状态</option>
              {availableBankStatuses.map((st) => (
                <option key={st} value={st}>
                  {bankStatusLabel(st)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={resetBankFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw size={14} />
              重置
            </button>
          </KaratFilters>

          <div className={panelClass}>
            {loadingBank && questionSets.length === 0 ? (
              <div className="flex h-52 items-center justify-center gap-2 text-sm text-slate-500">
                <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" />
                正在加载 Karat 题库健康度...
              </div>
            ) : (
              <KaratTable
                cards={cards}
                variant="bank"
                label="题库健康度"
                sort={bankSort}
                fields={{
                  title: "题组名称",
                  domain: "方向",
                  sessions_count: "使用场次",
                  completion_rate: "完考率",
                  avg_score: "均分",
                  avg_hints: "均 Hint",
                }}
                ascendingFields={["title", "domain"]}
                onSort={setBankSort}
                resetKey={JSON.stringify([bankKeyword, ...bankFilters])}
                header={
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
                    <tr>
                      <TableHeaderCell
                        label="题组名称"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="title"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="asc"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(prev, key as "title", order),
                          )
                        }
                      />
                      <TableHeaderCell
                        label="方向 / 职级"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="domain"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="asc"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(prev, key as "domain", order),
                          )
                        }
                        filterActive={Boolean(
                          bankDomainFilter || bankLevelFilter,
                        )}
                        filterTitle="筛选方向与职级"
                        onClearFilter={() => {
                          setBankDomainFilter("");
                          setBankLevelFilter("");
                        }}
                        renderFilter={() => (
                          <div className="space-y-2.5">
                            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span>岗位方向</span>
                              <select
                                value={bankDomainFilter}
                                onChange={(e) =>
                                  setBankDomainFilter(e.target.value)
                                }
                                className={popoverInputClassName}
                              >
                                <option value="">全部方向</option>
                                {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="block space-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span>职级</span>
                              <select
                                value={bankLevelFilter}
                                onChange={(e) =>
                                  setBankLevelFilter(e.target.value)
                                }
                                className={popoverInputClassName}
                              >
                                <option value="">全部职级</option>
                                {availableBankLevels.map((lv) => (
                                  <option key={lv} value={lv}>
                                    {lv.toUpperCase()}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                      />
                      <TableHeaderCell
                        label="来源"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        filterActive={Boolean(bankSourceFilter)}
                        filterTitle="筛选题组来源"
                        onClearFilter={() => setBankSourceFilter("")}
                        renderFilter={(close) => (
                          <ColumnFilterOptionList<"" | "seeded" | "custom">
                            value={bankSourceFilter}
                            options={[
                              { value: "", label: "全部来源" },
                              { value: "seeded", label: "内置双语题库" },
                              { value: "custom", label: "AI 定制" },
                            ]}
                            onChange={setBankSourceFilter}
                            onClose={close}
                          />
                        )}
                      />
                      <TableHeaderCell
                        label="使用场次"
                        align="right"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="sessions_count"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="desc"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(
                              prev,
                              key as "sessions_count",
                              order,
                            ),
                          )
                        }
                      />
                      <TableHeaderCell
                        label="完考率"
                        align="right"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="completion_rate"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="desc"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(
                              prev,
                              key as "completion_rate",
                              order,
                            ),
                          )
                        }
                      />
                      <TableHeaderCell
                        label="均分"
                        align="right"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="avg_score"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="desc"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(prev, key as "avg_score", order),
                          )
                        }
                      />
                      <TableHeaderCell
                        label="均 Hint / 解锁 Part"
                        align="right"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        sortKey="avg_hints"
                        activeSortBy={bankSort.sortBy}
                        activeSortOrder={bankSort.sortOrder}
                        defaultSortOrder="desc"
                        sortTooltip="按平均 Hint 次数排序"
                        onSort={(key, order) =>
                          setBankSort((prev) =>
                            toggleSortState(prev, key as "avg_hints", order),
                          )
                        }
                      />
                      <TableHeaderCell
                        label="状态"
                        className="whitespace-nowrap px-4 py-3 font-semibold"
                        filterActive={Boolean(bankStatusFilter)}
                        filterTitle="筛选题组状态"
                        onClearFilter={() => setBankStatusFilter("")}
                        renderFilter={(close) => (
                          <ColumnFilterOptionList
                            value={bankStatusFilter}
                            options={[
                              { value: "", label: "全部状态" },
                              ...availableBankStatuses.map((st) => ({
                                value: st,
                                label: bankStatusLabel(st),
                              })),
                            ]}
                            onChange={setBankStatusFilter}
                            onClose={close}
                          />
                        )}
                      />
                      <th className="px-4 py-3 text-right font-semibold">
                        管理
                      </th>
                    </tr>
                  </thead>
                }
              >
                {filteredQuestionSets.length === 0 ? (
                  <Row>
                    <Cell
                      colSpan={9}
                      className="py-16 text-center text-sm text-slate-400"
                    >
                      没有匹配筛选条件的题组。
                    </Cell>
                  </Row>
                ) : (
                  filteredQuestionSets.map((q) => (
                    <Row
                      key={q.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <Cell data-wide className="max-w-[300px] px-4 py-3">
                        <div className="font-semibold">
                          {q.title_zh || q.title}
                        </div>
                        <div className="font-mono text-sm text-slate-400">
                          #{q.id} · {q.slug}
                        </div>
                      </Cell>
                      <Cell data-wide className="px-4 py-3 md:min-w-44">
                        <span className="font-medium">
                          {DOMAIN_LABELS[q.domain] || q.domain}
                        </span>
                        <span className="ml-1.5 uppercase text-slate-400">
                          {q.level}
                        </span>
                      </Cell>
                      <Cell data-wide className="px-4 py-3 md:min-w-36">
                        {q.is_seeded ? (
                          <span className="rounded-md bg-teal-500/15 px-2 py-0.5 font-medium text-teal-700 dark:text-teal-300">
                            内置双语题库
                          </span>
                        ) : (
                          <span className="rounded-md bg-violet-500/15 px-2 py-0.5 font-medium text-violet-700 dark:text-violet-300">
                            AI 定制（{q.creator_username || "用户"}）
                          </span>
                        )}
                      </Cell>
                      <Cell data-label="使用场次" className="px-4 py-3 text-right font-mono">
                        {q.sessions_count}
                      </Cell>
                      <Cell data-label="完考率" className="px-4 py-3 text-right font-mono">
                        {q.sessions_count ? `${q.completion_rate}%` : "—"}
                      </Cell>
                      <Cell data-label="均分" className="px-4 py-3 text-right font-mono font-semibold">
                        {q.avg_score != null ? q.avg_score : "—"}
                      </Cell>
                      <Cell data-label="均 Hint / 解锁" className="px-4 py-3 text-right font-mono">
                        {q.sessions_count
                          ? `${q.avg_hints ?? 0} / P${q.avg_unlocked_part ?? 0}`
                          : "—"}
                      </Cell>
                      <Cell className="px-4 py-3 md:whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            q.verification_status === "verified"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : ["disabled", "superseded"].includes(q.verification_status)
                                ? "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {bankStatusLabel(q.verification_status)}
                        </span>
                      </Cell>
                      <Cell className="px-4 py-3 text-right">
                        {q.verification_status === "superseded" ? (
                          <span className="text-slate-500 dark:text-slate-400">仅供回放</span>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingQsetId === q.id}
                            onClick={() => void handleToggleQuestionSet(q)}
                            className="rounded-lg border border-slate-200 px-3 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            {q.verification_status === "verified" ? "停用" : "启用"}
                          </button>
                        )}
                      </Cell>
                    </Row>
                  ))
                )}
              </KaratTable>
            )}
          </div>
        </div>
      )}

      {/* Session Replay Slide-over Drawer */}
      {inspectedUid && (
        <KaratSessionInspectorDrawer
          loading={drawerLoading}
          detail={drawerDetail}
          error={drawerError}
          onClose={() => openSessionInspector(null)}
          onEnableOrCopyShare={handleAdminEnableOrCopyShare}
          onRevokeShare={handleAdminRevokeShare}
          onExportReport={handleAdminExportReport}
          onEditProfile={setEditingProfileUserId}
          onManageBan={setBanningUserId}
          currentAdminId={currentAdminId}
          shareBusyUid={shareBusyUid}
          exportBusyUid={exportBusyUid}
        />
      )}

      {/* Candidate Exam Ban & Audit Trail Modal */}
      {banningUserId != null && (
        <KaratExamBanModal
          key={banningUserId}
          targetUserId={banningUserId}
          onClose={() => setBanningUserId(null)}
          onUpdated={({ candidate }) => {
            setRefreshKey((version) => version + 1);
            setDrawerDetail((previous) =>
              previous?.session.user_id === candidate.user_id
                ? {
                    ...previous,
                    session: {
                      ...previous.session,
                      is_exam_banned: candidate.is_exam_banned,
                      exam_ban_reason: candidate.exam_ban_reason,
                      exam_banned_at: candidate.exam_banned_at,
                      exam_banned_by_user_id: candidate.exam_banned_by_user_id,
                      exam_banned_by_name: candidate.exam_banned_by_name,
                    },
                  }
                : previous
            );
          }}
        />
      )}

      {/* Admin Candidate / SPM Fallback Profile Modal */}
      {editingProfileUserId != null && (
        <KaratAdminProfileModal
          key={editingProfileUserId}
          targetUserId={editingProfileUserId}
          currentAdminId={currentAdminId}
          onClose={() => setEditingProfileUserId(null)}
          onSaved={(updated) => {
            // Reassignment can move the last result off the current page.
            if (spmFilter !== "all" || departmentFilter !== "all" || keyword.trim()) setPage(1);
            setRefreshKey((version) => version + 1);
            setDrawerDetail((previous) =>
              previous?.session.user_id === updated.user_id
                ? { ...previous, session: { ...previous.session, ...updated } }
                : previous
            );
          }}
        />
      )}
    </div>
  );
}
