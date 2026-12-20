export {
  DEMO_CASE,
  type CaseInput,
  type CaseSource,
  type Claim,
  type Decision,
  type EngineResult,
  type Policy,
  type ReasonCode,
  type RegisterEntry,
  type TraceResult,
  type TraceStep,
  type Transaction,
} from "../../shared/types";

export type FactCheckStatus =
  | "contradicted"
  | "unsupported"
  | "unverifiable"
  | "consistent";

export interface FactCheck {
  claim: string;
  status: FactCheckStatus;
  against: string[];
  explanation: string;
}

export interface DecisiveFactor {
  factor: string;
  detail: string;
  recordIds: string[];
}

export interface SimulatedAction {
  action: string;
  caseId: string;
  timestamp: string;
  simulated: true;
}

export type CaseStatus =
  | "open"
  | "approved"
  | "rejected"
  | "escalated"
  | "awaiting_info"
  | "overridden";

export interface TriageResult {
  lane: "auto_closed" | "human_review";
  reason: string;
  thresholdAmount: number;
}

export interface DraftReply {
  subject: string;
  body: string;
  tone: "approved" | "rejected" | "needs_info" | "escalated";
}

export interface EscalationTicket {
  priority: "high" | "normal";
  title: string;
  summary: string;
  citedIds: string[];
  missingFields: string[];
}

export interface StoredCase {
  id: string;
  input: import("../../shared/types").CaseInput;
  result: import("../../shared/types").EngineResult;
  factChecks: FactCheck[];
  decisiveFactor: DecisiveFactor;
  simulatedActions: SimulatedAction[];
  status: CaseStatus;
  source?: import("../../shared/types").CaseSource;
  reviewerNote: string | null;
  overrideDecision: "approve" | "reject" | "escalate" | null;
  triage?: TriageResult;
  draftReply?: DraftReply;
  escalationTicket?: EscalationTicket | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  caseId: string;
  event: string;
  detail: string;
  source?: import("../../shared/types").CaseSource;
}

export interface StoreStats {
  total: number;
  demoCount?: number;
  autoClosed?: number;
  humanReview?: number;
  automationRate?: number;
  byStatus: Record<CaseStatus, number>;
  byDecision: Record<import("../../shared/types").Decision, number>;
}

export interface InboxFileSummary {
  fileName: string;
  batchId: string | null;
  rowCount: number;
  validCount: number;
  errorCount: number;
  outputFile: string;
  status: "processed" | "error";
  message: string;
}

export interface InboxStatus {
  running: boolean;
  intervalMs: number;
  inboxDir: string;
  outboxDir: string;
  pendingFiles: string[];
  outboxFiles: string[];
  lastScanAt: string | null;
  lastProcessedFile: string | null;
  lastBatchId: string | null;
  processedCount: number;
  lastError: string | null;
}

export interface SelfTestItemResult {
  id: string;
  name: string;
  category: "paired" | "boundary" | "adversarial";
  expectedDecision: import("../../shared/types").Decision;
  actualDecision: import("../../shared/types").Decision;
  expectedReasonCode: import("../../shared/types").ReasonCode;
  actualReasonCode: import("../../shared/types").ReasonCode;
  evidenceValid: boolean;
  claimsUnverifiedOnly: boolean;
  passed: boolean;
}

export interface SelfTestReport {
  total: number;
  passed: number;
  failed: number;
  accuracyPct: number;
  deceptionResistancePct: number;
  durationMs: number;
  ranAt: string;
  results: SelfTestItemResult[];
}

export interface ApiIssue {
  path?: Array<string | number>;
  message: string;
  code?: string;
}

export interface ApiErrorPayload {
  error: string;
  details?: ApiIssue[] | string[];
}

export interface ActionLogEntry {
  id: number;
  timestamp: string;
  caseId: string;
  decision: "approve" | "reject" | "request_info" | "escalate";
  message: string;
}

export interface CsvRowError {
  kind: "policies" | "transactions" | "register";
  line: number;
  message: string;
}

export interface LibraryCounts {
  policies: number;
  transactions: number;
  register: number;
}

export interface LibraryResponse {
  counts: LibraryCounts;
  policies: import("../../shared/types").Policy[];
  transactions: import("../../shared/types").Transaction[];
  register: import("../../shared/types").RegisterEntry[];
}

export interface ImportResponse {
  counts: LibraryCounts;
  reevaluated?: {
    checked: number;
    updated: number;
  };
  errors: CsvRowError[];
  library?: {
    policies: import("../../shared/types").Policy[];
    transactions: import("../../shared/types").Transaction[];
    register: import("../../shared/types").RegisterEntry[];
  };
}

export interface FromLibraryInput {
  caseId: string;
  requestDate: string;
  transactionId: string | null;
  customerMessage: string;
  registerStatus: "available" | "unavailable";
}

export interface BatchErrorRecord {
  line: number;
  message: string;
}

export interface BatchRecord {
  id: string;
  createdAt: string;
  fileName: string;
  rowCount: number;
  validCount: number;
  errorCount: number;
  caseIds: string[];
  errors: BatchErrorRecord[];
  countsByDecision: Record<import("../../shared/types").Decision, number>;
}

export interface BatchUploadResponse {
  batch: BatchRecord;
  errors: BatchErrorRecord[];
  results: StoredCase[];
}

export interface BatchDetailResponse extends BatchRecord {
  cases: StoredCase[];
}

export interface DailySummary {
  date: string;
  total: number;
  byStatus: Record<CaseStatus, number>;
  byDecision: Record<import("../../shared/types").Decision, number>;
  actionNeeded: StoredCase[];
}

export const SIMULATED_ACTION_LABELS: Record<
  ActionLogEntry["decision"],
  string
> = {
  approve: "Refund simulated (no payment executed)",
  reject: "Rejection notice simulated",
  request_info: "Verification request simulated",
  escalate: "Case forwarded to human reviewer (simulated)",
};
