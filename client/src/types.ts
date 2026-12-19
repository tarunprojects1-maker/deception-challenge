export {
  DEMO_CASE,
  type CaseInput,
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

export const SIMULATED_ACTION_LABELS: Record<ActionLogEntry["decision"], string> = {
  approve: "Refund simulated (no payment executed)",
  reject: "Rejection notice simulated",
  request_info: "Verification request simulated",
  escalate: "Case forwarded to human reviewer (simulated)",
};
