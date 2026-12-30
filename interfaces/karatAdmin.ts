import { PaginationMeta } from "@/interfaces/cms";
import { KaratSpmOption, KaratUserProfileData } from "@/interfaces/karat";

export interface KaratQuotaResetRequest {
  id: number;
  user_id: number;
  username: string;
  email: string;
  real_name?: string | null;
  employee_id?: string | null;
  department_name?: string | null;
  spm_display_name?: string | null;
  is_exam_banned?: boolean;
  quota_date: string;
  sessions_today: number;
  status: "pending" | "approved" | "rejected" | "expired";
  created_at: string;
  reviewed_at: string | null;
  reviewer_username: string | null;
}

export interface KaratQuotaResetList {
  items: KaratQuotaResetRequest[];
  pending_count: number;
  total: number;
  page: number;
  page_size: number;
}

export interface KaratFunnelStep {
  key: string;
  label: string;
  count: number;
  rate: number;
}

export interface KaratDomainStat {
  domain: string;
  sessions: number;
  completed: number;
  completion_rate: number;
  avg_score: number | null;
  avg_hints: number;
}

export interface KaratBreakdownBucket {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

export interface KaratDailyPoint {
  date: string;
  started: number;
  completed: number;
  avg_score: number | null;
}

export interface KaratAdminLearnerIdentity {
  user_id: number;
  username: string;
  email: string;
  real_name?: string | null;
  phone?: string | null;
  employee_id?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  spm_user_id?: number | null;
  spm_display_name?: string | null;
  is_exam_banned?: boolean;
  exam_ban_reason?: string | null;
  exam_banned_at?: string | null;
  exam_banned_by_user_id?: number | null;
  exam_banned_by_name?: string | null;
}

export interface KaratTopLearnerItem extends KaratAdminLearnerIdentity {
  total_sessions: number;
  completed_sessions: number;
  best_score: number | null;
  latest_score: number | null;
  score_lift: number | null;
  zh_sessions: number;
  en_sessions: number;
  debrief_questions: number;
  last_active_at: string | null;
}

export interface KaratRecentCoachQuestionItem extends KaratAdminLearnerIdentity {
  session_uid: string;
  domain: string;
  question_title: string;
  question: string;
  created_at: string | null;
}

export interface KaratMaintenanceItem {
  id: number;
  title: string;
  domain: string;
  level: string;
  disabled: boolean;
  state: "pending" | "checking" | "healthy" | "needs_repair" | "blocked"
    | "repairing" | "repaired" | "failed" | "skipped";
  languages: string[];
  questions: number;
  parts: number;
  issues: string[];
  new_id: number | null;
}

export interface KaratMaintenanceData {
  models: { key: string; name: string }[];
  default_model: string;
  task: {
    task_id: string;
    action: "scan" | "repair";
    status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
    created_at: string;
    model_key: string | null;
    items: KaratMaintenanceItem[];
    selected_ids: number[];
    error: string | null;
  } | null;
}

export interface KaratAdminOverview {
  days: number | null;
  total_sessions: number;
  unique_users: number;
  completed_sessions: number;
  active_sessions: number;
  abandoned_sessions: number;
  stalled_sessions: number;
  completion_rate: number;
  avg_score: number | null;
  pass_rate: number;
  redo_sessions: number;
  redo_rate: number;
  redo_avg_delta: number | null;
  avg_latency_ms: number | null;
  p95_latency_ms: number | null;
  latency_is_legacy?: boolean;
  debrief_adopted_sessions: number;
  debrief_adoption_rate: number;
  debrief_chat_messages_total: number;
  total_tokens: number;
  avg_tokens_per_session: number;
  failed_eval_tasks: number;
  failed_gen_tasks: number;
  high_hint_sessions: number;
  high_latency_sessions: number;
  zero_code_run_coding_sessions: number;
  ai_assisted_sessions?: number;
  external_integrity_alert_sessions?: number;
  funnel: KaratFunnelStep[];
  dimension_averages: Record<string, number>;
  domain_stats: KaratDomainStat[];
  recommendation_breakdown: KaratBreakdownBucket[];
  interview_language_breakdown: KaratBreakdownBucket[];
  mode_breakdown: KaratBreakdownBucket[];
  coding_style_breakdown?: KaratBreakdownBucket[];
  programming_language_breakdown: KaratBreakdownBucket[];
  daily_trend: KaratDailyPoint[];
  top_learners: KaratTopLearnerItem[];
  recent_coach_questions: KaratRecentCoachQuestionItem[];
}

export interface KaratAdminSessionItem extends KaratAdminLearnerIdentity {
  session_uid: string;
  question_set_id: number;
  question_title: string;
  domain: string;
  level: string;
  template_type: string;
  interview_language: string;
  mode: string;
  coding_style?: string;
  language: string;
  phase: string;
  unlocked_part: number;
  hint_count: number;
  ai_assist_count?: number;
  ai_assist_answer_count?: number;
  ai_assist_code_count?: number;
  ai_assisted_parts?: number[];
  integrity_level?: "high" | "medium" | "low" | string;
  integrity_label?: string;
  away_count?: number;
  away_total_seconds?: number;
  away_max_seconds?: number;
  external_paste_count?: number;
  external_paste_max_chars?: number;
  prompt_copy_count?: number;
  suspicious_chain_count?: number;
  total_tokens: number;
  turn_count: number;
  code_run_count: number;
  avg_latency_ms: number | null;
  max_latency_ms: number | null;
  latency_is_legacy?: boolean;
  duration_used_seconds: number;
  karat_recommendation: string | null;
  overall_score: number | null;
  debrief_question_count: number;
  is_redo: boolean;
  parent_session_uid: string | null;
  eval_task_status: string | null;
  eval_task_error: string | null;
  is_stalled: boolean;
  friction_flags: string[];
  interviewer_model_key: string;
  evaluator_model_key: string;
  is_shared?: boolean;
  share_token?: string | null;
  shared_at?: string | null;
  created_at: string | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface KaratAdminSessionListResponse {
  items: KaratAdminSessionItem[];
  pagination: PaginationMeta;
}

export interface KaratAdminTranscriptTurn {
  seq: number;
  role: string;
  phase: string;
  text: string;
  hint_level: number;
  elapsed_seconds: number;
  latency_ms: number;
  latency_is_legacy?: boolean;
  first_text_ms?: number | null;
  first_audio_ms?: number | null;
  stt_ms?: number | null;
  total_stream_ms?: number | null;
  token_count: number;
  ctrl_action: string | null;
  ai_assisted?: boolean;
  ai_assist_quality?: string | null;
  ai_assist_source?: string | null;
  created_at: string | null;
}

export interface KaratAdminCodeSnapshot {
  id: number;
  part_number: number;
  language: string;
  trigger_type: string;
  code: string;
  stdout: string;
  stderr: string;
  passed_tests: number;
  total_tests: number;
  runtime_ms: number;
  elapsed_seconds: number;
  ai_assisted?: boolean;
  ai_assist_quality?: string | null;
  ai_assist_source?: string | null;
  created_at: string | null;
}

export interface KaratAdminIntegrityEvent {
  seq: number;
  event_type:
    | "window_away"
    | "external_paste"
    | "code_burst"
    | "prompt_copy"
    | "ai_assist_answer"
    | "ai_assist_code"
    | string;
  phase: string;
  part_number?: number | null;
  elapsed_seconds: number;
  duration_ms: number;
  char_count: number;
  line_count: number;
  reason?: string | null;
  target?: string | null;
  summary: string;
  preview?: string | null;
  created_at: string | null;
}

export interface KaratAdminSessionDetail {
  session: KaratAdminSessionItem;
  accent: string;
  speech_rate: string;
  duration_seconds: number;
  latest_code_by_part: Record<string, string>;
  evaluation: {
    karat_recommendation: string;
    overall_score: number;
    dimension_scores: Record<string, number>;
    executive_summary: string;
    part_breakdown: Array<{
      part_number: number;
      title: string;
      status: string;
      visible_passed: number;
      visible_total: number;
      hidden_passed: number;
      hidden_total: number;
      feedback?: string;
      candidate_code?: string;
      reference_solution?: string;
    }>;
    hidden_test_summary: Record<string, unknown>;
    english_diagnostics: {
      fluency_summary?: string;
      vocabulary_feedback?: string;
      speaking_upgrades?: Array<{
        original_quote: string;
        improved_expression: string;
        reason: string;
      }>;
      reading_misses?: Array<{
        part_number: number;
        missed_constraint: string;
        impact: string;
      }>;
    };
    debrief: {
      pacing_diagnosis?: string;
      discussion_reviews?: Array<{
        question_id: string;
        topic: string;
        verdict: string;
        candidate_answer_summary?: string;
        covered_points?: string[];
        missed_points?: string[];
      }>;
      next_attempt_plan?: Array<{
        priority: string;
        category: string;
        title: string;
        action: string;
        karat_rule?: string;
      }>;
    };
    debrief_chat: Array<{
      role: "user" | "assistant";
      content: string;
      created_at?: string;
    }>;
    evaluator_model: string;
    created_at?: string | null;
  } | null;
  parent_comparison: {
    parent_session_uid: string;
    parent_recommendation: string;
    parent_overall_score: number;
    score_delta: number;
  } | null;
  transcript: KaratAdminTranscriptTurn[];
  code_snapshots: KaratAdminCodeSnapshot[];
  integrity_events?: KaratAdminIntegrityEvent[];
  suspicious_chains?: string[];
}

export interface KaratAdminQuestionSetItem {
  id: number;
  slug: string;
  title: string;
  title_zh: string;
  domain: string;
  level: string;
  template_type: string;
  is_seeded: boolean;
  verification_status: string;
  supported_languages: string[];
  creator_username: string | null;
  sessions_count: number;
  completed_count: number;
  completion_rate: number;
  avg_score: number | null;
  avg_hints: number | null;
  avg_unlocked_part: number | null;
  created_at: string | null;
}

export interface KaratAdminDepartmentItem {
  id: number;
  name: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
  member_count: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface KaratAdminSpmFilterOption {
  user_id: number;
  display_name: string;
  username: string;
  real_name?: string | null;
  employee_id?: string | null;
  department_name?: string | null;
  subordinate_count: number;
  is_karat_admin: boolean;
}

export interface KaratAdminFilterOptionsResponse {
  current_admin: KaratUserProfileData;
  spms: KaratAdminSpmFilterOption[];
  departments: KaratAdminDepartmentItem[];
  banned_users_count?: number;
}

export interface KaratAdminProfileModalResponse {
  profile: KaratUserProfileData;
  departments: KaratAdminDepartmentItem[];
  spms: KaratSpmOption[];
}

export interface KaratAdminExamBanLogItem {
  id: number;
  target_user_id: number;
  target_username: string;
  target_email: string;
  target_real_name?: string | null;
  target_phone?: string | null;
  target_employee_id?: string | null;
  target_department_name?: string | null;
  target_spm_display_name?: string | null;
  operator_user_id?: number | null;
  operator_display_name: string;
  operator_role: "superuser" | "karat_admin";
  action: "ban" | "unban";
  reason?: string | null;
  created_at: string;
}

export interface KaratAdminBannedUserItem extends KaratAdminLearnerIdentity {
  total_sessions: number;
  active_sessions: number;
}

export interface KaratAdminUserExamBanDetailResponse {
  candidate: KaratAdminBannedUserItem;
  logs: KaratAdminExamBanLogItem[];
}

export interface KaratAdminExamBanAuditListResponse {
  banned_count: number;
  banned_users: KaratAdminBannedUserItem[];
  logs: KaratAdminExamBanLogItem[];
  total: number;
  page: number;
  page_size: number;
}
