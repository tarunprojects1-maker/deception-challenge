import { motion, useReducedMotion } from "framer-motion";
import type { Decision, ReasonCode } from "../types";

interface DecisionBadgeProps {
  caseId: string;
  decision: Decision;
  reasonCode: ReasonCode;
  compact?: boolean;
}

const DECISION_LABELS: Record<Decision, string> = {
  approve: "APPROVE",
  reject: "REJECT",
  request_info: "REQUEST INFO",
  escalate: "ESCALATE",
};

export function DecisionBadge({
  caseId,
  decision,
  reasonCode,
  compact = false,
}: DecisionBadgeProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={`dd-panel ${compact ? "p-5" : "p-6"}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="dd-text-muted text-xs font-semibold uppercase tracking-wider">
          Decision Outcome
        </h2>
        <span className="dd-text-muted rounded-full bg-black/5 px-3 py-1 font-mono text-xs font-semibold dark:bg-white/10">
          {caseId}
        </span>
      </div>

      <div className="flex flex-col items-start gap-3">
        <motion.div
          key={`${caseId}-${decision}-${reasonCode}`}
          initial={prefersReducedMotion ? false : { scale: 0.92, opacity: 0.7 }}
          animate={
            prefersReducedMotion
              ? { scale: 1, opacity: 1 }
              : { scale: [0.92, 1.06, 1], opacity: 1 }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.45, times: [0, 0.55, 1], ease: "easeOut" }
          }
          className={`dd-badge dd-badge-${decision} ${compact ? "" : "dd-badge-lg"}`}
        >
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: "currentColor" }}
          />
          <span>{DECISION_LABELS[decision]}</span>
        </motion.div>

        <div className="dd-text-muted flex items-center gap-2 text-sm">
          <span className="font-medium">Reason code:</span>
          <code className="dd-text-primary rounded-lg bg-black/5 px-2.5 py-1 font-mono text-xs font-semibold dark:bg-white/10">
            {reasonCode}
          </code>
        </div>
      </div>
    </div>
  );
}
