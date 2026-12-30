export type KaratDomain = "backend" | "frontend" | "data" | "devops" | "qa" | "ml_ai";
export type KaratLevel = "junior" | "mid" | "senior";
export type KaratTemplateType =
  | "coding_1"
  | "coding_2"
  | "coding_3"
  | "standard_60"
  | "coding_50"
  | "sprint_30";
export type KaratInterviewLanguage = "en" | "zh";
export type KaratMode = "practice" | "exam";
export type KaratCodingStyle = "greenfield" | "debug_modify";
export type KaratCodingStylePreference = "random" | "greenfield" | "debug_modify";
export type KaratAccent = "us" | "uk" | "in" | "au";
export type KaratSpeechRate = "slow" | "normal" | "fast";
export type KaratLanguage = "python" | "javascript" | "typescript" | "java" | "go" | "sql";

export interface KaratDomainOption {
  key: KaratDomain;
  label: string;
  subtitle: string;
  default_language: KaratLanguage;
  languages: KaratLanguage[];
}

export interface KaratTemplateOption {
  key: KaratTemplateType;
  label: string;
  max_coding_parts: number;
  duration_seconds: number;
  discussion_minutes: number;
  coding_minutes: number;
  has_discussion: boolean;
  description: string;
}

export interface KaratQuestionSetSummary {
  id: number;
  slug: string;
  title: string;
  title_zh?: string;
  domain: KaratDomain;
  level: KaratLevel;
  is_seeded: boolean;
  summary_en: string;
  summary_zh?: string;
  supported_languages: KaratLanguage[];
}

export interface KaratDailySessionQuota {
  limit: number;
  used: number;
  remaining: number;
  resets_at: string;
  timezone: string;
  is_exam_banned?: boolean;
  latest_request?: {
    id: number;
    status: "pending" | "approved" | "rejected";
    created_at: string;
    reviewed_at: string | null;
  } | null;
  notification?: {
    id: number;
    status: "approved" | "rejected";
    message: string;
  } | null;
}

export interface KaratOptionsResponse {
  daily_session_quota?: KaratDailySessionQuota;
  domains: KaratDomainOption[];
  interview_languages?: {
    key: KaratInterviewLanguage;
    label: string;
    subtitle: string;
  }[];
  coding_styles?: {
    key: KaratCodingStylePreference;
    label: string;
    short_label: string;
    subtitle: string;
  }[];
  levels: { key: KaratLevel; label: string }[];
  templates: KaratTemplateOption[];
  accents: { key: KaratAccent; label: string }[];
  speech_rates: { key: KaratSpeechRate; label: string }[];
  models: { id: number; key: string; name: string; tag?: string; disabled?: boolean }[];
  defaults: {
    interviewer_model_key: string;
    evaluator_model_key: string;
    template_type?: KaratTemplateType;
  };
  question_sets: KaratQuestionSetSummary[];
  sandbox_health: {
    ok: boolean;
    installed_runtimes: string[];
    error?: string;
  };
}

export interface PublicVisibleTestCase {
  name: string;
  mode: "function" | "script" | "sql";
  args: unknown[];
  script_snippet?: string;
  sql_setup_preview?: string;
  expected: unknown;
  unordered?: boolean;
}

export interface PublicCodingPartView {
  part_number: number;
  source_part_number?: number;
  title: string;
  prompt_markdown_en: string;
  shared_context_markdown?: string;
  shared_context_auto_open?: boolean;
  glossary_en: Record<string, string>;
  entry_function?: Record<string, string>;
  starter_code: Record<string, string>;
  debug_task_note?: string;
  visible_test_count: number;
  visible_tests?: PublicVisibleTestCase[];
}

export interface TranscriptTurnItem {
  seq: number;
  role: "interviewer" | "candidate" | string;
  phase: string;
  text: string;
  hint_level: number;
  elapsed_seconds: number;
  ai_assisted?: boolean;
  ai_assist_quality?: string | null;
  created_at?: string;
}

export interface KaratCreateSessionRequest {
  domain: KaratDomain;
  level: KaratLevel;
  template_type: KaratTemplateType;
  interview_language: KaratInterviewLanguage;
  mode: KaratMode;
  coding_style: KaratCodingStylePreference;
  language: KaratLanguage;
  accent?: KaratAccent;
  speech_rate?: KaratSpeechRate;
  interviewer_model_key?: string;
  evaluator_model_key?: string;
  question_set_id?: number;
  redo_from_session_uid?: string;
}

export interface KaratSessionDetail {
  session_uid: string;
  question_set_id: number;
  question_title: string;
  parent_session_uid?: string | null;
  domain: KaratDomain;
  level: KaratLevel;
  template_type: KaratTemplateType;
  interview_language: KaratInterviewLanguage;
  mode: KaratMode;
  coding_style?: KaratCodingStyle;
  accent: KaratAccent;
  speech_rate: KaratSpeechRate;
  language: KaratLanguage;
  supported_languages: KaratLanguage[];
  interviewer_model_key: string;
  evaluator_model_key: string;
  phase: string;
  unlocked_part: number;
  total_parts: number;
  discussion_index: number;
  total_discussions: number;
  duration_seconds: number;
  elapsed_seconds: number;
  remaining_seconds: number;
  started_at?: string | null;
  ended_at?: string | null;
  hint_count: number;
  eval_task_id?: string | null;
  current_discussion_prompt?: string | null;
  unlocked_parts: PublicCodingPartView[];
  latest_code_by_part: Record<string, string>;
  transcript: TranscriptTurnItem[];
}

export interface TestCaseResultItem {
  name: string;
  passed: boolean;
  expected?: string | null;
  actual?: string | null;
  error?: string | null;
  runtime_ms: number;
}

export interface CodeExecutionResponse {
  stdout: string;
  stderr: string;
  exit_code: number;
  runtime_ms: number;
  timed_out: boolean;
  passed_tests: number;
  total_tests: number;
  cases: TestCaseResultItem[];
}

export interface KaratHistoryItem {
  session_uid: string;
  question_title: string;
  domain: KaratDomain;
  level: KaratLevel;
  template_type: KaratTemplateType;
  interview_language: KaratInterviewLanguage;
  mode: KaratMode;
  coding_style?: KaratCodingStyle;
  language: KaratLanguage;
  phase: string;
  hint_count: number;
  ai_assist_count?: number;
  karat_recommendation?: string | null;
  overall_score?: number | null;
  parent_session_uid?: string | null;
  created_at?: string | null;
  ended_at?: string | null;
}

export interface SpeakingUpgradeItem {
  original_quote: string;
  improved_expression: string;
  reason: string;
}

export interface ReadingMissItem {
  part_number: number;
  missed_constraint: string;
  impact: string;
}

export interface EnglishDiagnosticsReport {
  fluency_summary: string;
  vocabulary_feedback: string;
  speaking_upgrades: SpeakingUpgradeItem[];
  reading_misses: ReadingMissItem[];
}

export interface FailedTestCaseItem {
  name: string;
  expected?: string | null;
  actual?: string | null;
  error?: string | null;
}

export interface PartBreakdownItem {
  part_number: number;
  title: string;
  status: "completed" | "partial" | "not_attempted";
  visible_passed: number;
  visible_total: number;
  hidden_passed: number;
  hidden_total: number;
  prompt_markdown?: string;
  debug_starter_code?: string;
  candidate_code: string;
  reference_solution: string;
  expected_complexity: Record<string, string>;
  feedback: string;
  approach_walkthrough?: string;
  improvement_tips?: string[];
  failed_cases?: FailedTestCaseItem[];
}

export interface DiscussionReviewItem {
  question_id: string;
  topic: string;
  prompt_en: string;
  prompt_zh: string;
  verdict: "strong" | "adequate" | "weak" | "skipped";
  candidate_answer_summary: string;
  covered_points: string[];
  missed_points: string[];
  better_answer_zh: string;
  better_answer_en: string;
  coaching_tip: string;
}

export interface ActionPlanItem {
  priority: "P0" | "P1" | "P2";
  category: string;
  title: string;
  action: string;
  karat_rule: string;
}

export interface DebriefCoachingReport {
  pacing_diagnosis: string;
  discussion_reviews: DiscussionReviewItem[];
  next_attempt_plan: ActionPlanItem[];
}

export interface DebriefCoachMessage {
  role: "user" | "assistant";
  content: string;
  created_at?: string;
}

export interface KaratIntegritySummary {
  integrity_level: "high" | "medium" | "low";
  integrity_label: string;
  away_count: number;
  away_total_seconds: number;
  away_max_seconds: number;
  external_paste_count: number;
  external_paste_total_chars: number;
  external_paste_max_chars: number;
  prompt_copy_count: number;
  suspicious_chain_count: number;
  suspicious_chain_descriptions: string[];
  audit_flags: string[];
}

export interface KaratEvaluationReport {
  session_uid: string;
  question_title: string;
  domain: KaratDomain;
  level: KaratLevel;
  template_type?: KaratTemplateType;
  interview_language: KaratInterviewLanguage;
  mode: KaratMode;
  coding_style?: KaratCodingStyle;
  language: KaratLanguage;
  karat_recommendation:
    | "Fast Track"
    | "Invite to Next Round"
    | "Requires Further Review"
    | "Do Not Pursue"
    | string;
  overall_score: number;
  dimension_scores: {
    problem_solving: number;
    working_code: number;
    complexity_analysis: number;
    autonomy_pacing: number;
    english_communication: number;
    [key: string]: number;
  };
  executive_summary: string;
  part_breakdown: PartBreakdownItem[];
  hidden_test_summary: Record<string, unknown>;
  english_diagnostics: EnglishDiagnosticsReport;
  debrief?: DebriefCoachingReport;
  debrief_chat?: DebriefCoachMessage[];
  has_ai_debrief?: boolean;
  transcript: TranscriptTurnItem[];
  hint_count: number;
  ai_assist_count?: number;
  ai_assisted_parts?: number[];
  integrity_summary?: KaratIntegritySummary;
  duration_used_seconds: number;
  evaluator_model: string;
  parent_comparison?: {
    parent_session_uid: string;
    parent_recommendation: string;
    parent_overall_score: number;
    score_delta: number;
    parent_dimension_scores: Record<string, number>;
  } | null;
  is_shared?: boolean;
  share_token?: string | null;
  shared_at?: string | null;
  created_at?: string | null;
}

export interface KaratShareStatus {
  is_shared: boolean;
  share_token?: string | null;
  shared_at?: string | null;
  share_path?: string | null;
}

export interface KaratSharedReport {
  share_token: string;
  shared_at?: string | null;
  candidate_name: string;
  question_title: string;
  domain: KaratDomain;
  level: KaratLevel;
  template_type?: KaratTemplateType;
  interview_language: KaratInterviewLanguage;
  mode: KaratMode;
  coding_style?: KaratCodingStyle;
  language: KaratLanguage;
  karat_recommendation: string;
  overall_score: number;
  dimension_scores: {
    problem_solving: number;
    working_code: number;
    complexity_analysis: number;
    autonomy_pacing: number;
    english_communication: number;
    [key: string]: number;
  };
  executive_summary: string;
  part_breakdown: PartBreakdownItem[];
  english_diagnostics: EnglishDiagnosticsReport;
  debrief?: DebriefCoachingReport;
  transcript: TranscriptTurnItem[];
  hint_count: number;
  ai_assist_count?: number;
  ai_assisted_parts?: number[];
  integrity_summary?: KaratIntegritySummary;
  duration_used_seconds: number;
  created_at?: string | null;
}

export interface KaratStateUpdateEvent {
  ai_seq: number;
  ai_full_text: string;
  phase: string;
  unlocked_part: number;
  discussion_index: number;
  hint_count: number;
  hint_level: number;
  action: string;
  elapsed_seconds: number;
  remaining_seconds: number;
  current_discussion_prompt?: string | null;
  unlocked_parts: PublicCodingPartView[];
}

export type KaratAutopilotQuality = "correct" | "partial" | "wrong";
export type KaratAutopilotAction = "answer" | "code";

export interface KaratAdminAutopilotResponse {
  action: KaratAutopilotAction;
  quality: KaratAutopilotQuality;
  answer_text?: string | null;
  code?: string | null;
  explanation: string;
  tokens_used: number;
}

export interface KaratDepartmentOption {
  id: number;
  name: string;
  is_active?: boolean;
}

export interface KaratSpmOption {
  user_id: number;
  display_name: string;
  username: string;
  real_name?: string | null;
  employee_id?: string | null;
  department_name?: string | null;
}

export interface KaratUserProfileData {
  user_id: number;
  username: string;
  email: string;
  is_karat_admin?: boolean;
  is_superuser?: boolean;
  real_name?: string | null;
  phone?: string | null;
  employee_id?: string | null;
  department_id?: number | null;
  department_name?: string | null;
  spm_user_id?: number | null;
  spm_display_name?: string | null;
}

export interface KaratUserProfileUpdatePayload {
  real_name?: string | null;
  phone?: string | null;
  employee_id?: string | null;
  department_id?: number | null;
  spm_user_id?: number | null;
}

export interface KaratProfileOverviewResponse {
  profile: KaratUserProfileData;
  departments: KaratDepartmentOption[];
  spms: KaratSpmOption[];
}
