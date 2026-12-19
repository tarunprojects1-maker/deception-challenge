import type { CaseStatus, Decision, FactCheckStatus } from "../types";

const DECISION_LABELS: Record<Decision, string> = {
  approve: "APPROVE",
  reject: "REJECT",
  request_info: "REQUEST INFO",
  escalate: "ESCALATE",
};

const STATUS_BADGE_MAP: Record<CaseStatus, string> = {
  open: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  approved: "dd-badge-approve",
  rejected: "dd-badge-reject",
  awaiting_info: "dd-badge-request_info",
  escalated: "dd-badge-escalate",
  overridden: "bg-slate-500/15 text-slate-800 dark:text-slate-100",
};

const FACT_CHECK_CLASSES: Record<FactCheckStatus, string> = {
  contradicted: "dd-badge-reject",
  unsupported: "dd-badge-request_info",
  unverifiable: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  consistent: "dd-badge-approve",
};

export function DecisionChip({ decision }: { decision: Decision }) {
  return (
    <span className={`dd-badge dd-badge-${decision}`}>
      {DECISION_LABELS[decision]}
    </span>
  );
}

export function StatusChip({ status }: { status: CaseStatus }) {
  return (
    <span className={`dd-badge ${STATUS_BADGE_MAP[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}

export function FactCheckChip({ status }: { status: FactCheckStatus }) {
  return (
    <span className={`dd-badge ${FACT_CHECK_CLASSES[status]}`}>
      {status}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-slate-500/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-700 dark:bg-white/15 dark:text-slate-200">
      DEMO
    </span>
  );
}
