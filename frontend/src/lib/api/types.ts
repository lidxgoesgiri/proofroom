/**
 * TypeScript types matching api/openapi.yaml (source of truth).
 */

export interface Source {
  doc: string;
  location: string;
  quote: string;
  line_id?: string | null;
}

export interface Fact {
  id: string;
  fact: string;
  value: number;
  unit: string;
  as_of: string | null;
  source: Source;
  extracted_by: string;
}

export interface ConflictOption {
  fact_id: string;
  doc: string;
  location: string;
  quote: string;
  value: number;
  derived: boolean;
  formula: string | null;
}

export interface Conflict {
  id: string;
  rule: string;
  severity: "critical" | "warning";
  fact: string;
  unit: string;
  as_of: string | null;
  facts: string[];
  options: ConflictOption[];
  detail: string;
}

export interface Usage {
  mode: "llm" | "ollama" | "regex" | "recorded";
  model: string | null;
  llm_calls: number;
  tokens: number;
  input_tokens?: number;
  output_tokens?: number;
  quotes_checked: number;
  quotes_rejected: number;
  rejected_facts?: number;
  truncated?: boolean;
  fallback_path?: string[];
  stage_ms?: Record<string, number>;
  duration_ms: number;
  recorded_at?: string | null;
}

export interface RunResult {
  run_id: string;
  created_at: string;
  expires_at: string;
  rules_version: string;
  extractor_version: string;
  facts: Fact[];
  conflicts: Conflict[];
  not_checked: string[];
  usage: Usage;
  signature: string;
}

export interface Documents {
  cap_table: string;
  financial_model: string;
  deck: string;
  deck_name: string;
  updates: Record<string, string>;
}

/** GET /api/v1/demo: the demo files plus a recorded model run of them, signed at request time. */
export interface DemoResponse {
  files: Documents;
  recorded_run: RunResult;
}

export type EvidenceKind = "bank" | "accounting" | "legal" | "contract" | "other";

export interface Evidence {
  document: string;
  kind: EvidenceKind;
}

export type DecisionType =
  | "choose_value"
  | "enter_value"
  | "definition_difference"
  | "defer";

export interface Decision {
  conflict_id: string;
  type: DecisionType;
  chosen_fact?: string | null;
  value?: number | null;
  definitions?: Record<string, string> | null;
  evidence?: Evidence | null;
  reason?: string | null;
  decided_at?: string | null;
}

export interface AffectedFact {
  fact: string;
  as_of: string | null;
  value: number;
  unit: string;
  formula: string;
}

export interface FixItem {
  doc: string;
  location: string;
  fact: string;
  current: number | null;
  should_be: number | null;
  note: string;
  conflict_id: string;
}

export interface PreviewRequest {
  run: RunResult;
  decision: Decision;
}

/** A document figure that this decision and an earlier one set to different values (export answers 422). */
export interface ClashItem {
  conflict_ids: string[]; // this decision first
  doc: string;
  location: string;
  fact: string;
  message: string;
}

export interface PreviewResult {
  resolved_value: number | null;
  affected_facts: AffectedFact[];
  documents_to_fix: FixItem[];
  clashes?: ClashItem[];
}

export interface SheetRow {
  fact: string;
  value: number | null;
  unit: string;
  as_of: string | null;
  source: string;
  evidence: string;
  decision: string | null;
  definitions?: Record<string, string> | null;
}

export interface DecisionLogEntry {
  conflict_id: string;
  rule: string;
  severity: string;
  fact: string;
  as_of: string | null;
  type: string;
  value: number | null;
  chosen_fact: string | null;
  definitions: Record<string, string> | null;
  evidence: Evidence | null;
  reason: string | null;
  decided_at: string;
}

export interface ExportRequest {
  run: RunResult;
  decisions: Decision[];
}

export interface ExportResult {
  fact_sheet_md: string;
  fact_sheet: SheetRow[];
  readiness_report_md: string;
  fix_list: FixItem[];
  fix_list_csv: string;
  decision_log: DecisionLogEntry[];
}

export interface ProblemErrorItem {
  file?: string | null;
  row?: number | null;
  column?: string | null;
  problem: string;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  errors?: ProblemErrorItem[];
  unknown?: string[];
  request_id?: string;
  retry_after?: number;
}

export interface CheckpointProblem extends Problem {
  undecided_critical: string[];
  missing_evidence: string[];
  invalid_decisions: Array<{
    conflict_id: string;
    messages: string[];
  }>;
}

export interface Health {
  status: string;
  version: string;
  mode: string;
  rules_version: string;
  models: Array<{ model: string; status: "ok" | "limited"; reset_at: string | null }>;
}
