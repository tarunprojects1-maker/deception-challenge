import { motion, useReducedMotion } from "framer-motion";
import type { Decision, ReasonCode } from "../types";

interface DecisionBadgeProps {
  caseId: string;
  decision: Decision;
  reasonCode: ReasonCode;
  compact?: boolean;
}

const DECISION_STYLES: Record<
  Decision,
  { badge: string; label: string; dot: string }
> = {
  approve: {
    badge:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
    label: "APPROVE",
    dot: "bg-emerald-500",
  },
  reject: {
    badge:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800",
    label: "REJECT",
    dot: "bg-rose-500",
  },
  request_info: {
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
    label: "REQUEST INFO",
    dot: "bg-amber-500",
  },
  escalate: {
    badge:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800",
    label: "ESCALATE",
    dot: "bg-purple-500",
  },
};

export function DecisionBadge({
  caseId,
  decision,
  reasonCode,
  compact = false,
}: DecisionBadgeProps) {
  const style = DECISION_STYLES[decision];
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
        compact ? "p-5" : "p-6"
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Decision Outcome
        </h2>
        <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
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
          className={`inline-flex items-center gap-3 rounded-2xl border font-bold tracking-tight ${
            compact ? "px-4 py-2 text-xl" : "px-5 py-3 text-2xl"
          } ${style.badge}`}
        >
          <span className={`h-3.5 w-3.5 rounded-full ${style.dot}`} />
          <span>{style.label}</span>
        </motion.div>

        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <span className="font-medium text-slate-500 dark:text-slate-400">
            Reason code:
          </span>
          <code className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
            {reasonCode}
          </code>
        </div>
      </div>
    </div>
  );
}
