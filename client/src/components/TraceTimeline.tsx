import { motion, useReducedMotion } from "framer-motion";
import type { TraceResult, TraceStep } from "../types";

interface TraceTimelineProps {
  trace: TraceStep[];
}

const STEP_STYLES: Record<TraceResult, { dot: string; badge: string }> = {
  pass: {
    dot: "bg-emerald-500 border-emerald-200 dark:border-emerald-900",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  fail: {
    dot: "bg-rose-500 border-rose-200 dark:border-rose-900",
    badge:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
  decided: {
    dot: "bg-indigo-600 border-indigo-200 dark:border-indigo-900",
    badge:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  },
  skipped: {
    dot: "bg-slate-300 border-slate-100 dark:bg-slate-600 dark:border-slate-800",
    badge:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

export function TraceTimeline({ trace }: TraceTimelineProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
        Engine trace
      </h3>

      <ol className="relative ml-2 space-y-4 border-l-2 border-slate-200 pl-6 dark:border-slate-700">
        {trace.map((item, idx) => {
          const style = STEP_STYLES[item.result];
          return (
            <motion.li
              key={`${item.step}-${item.check}`}
              initial={prefersReducedMotion ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.24, delay: idx * 0.28, ease: "easeOut" }
              }
              className="relative"
            >
              <span
                className={`absolute -left-[33px] top-1 h-4 w-4 rounded-full border-2 ${style.dot}`}
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Step {item.step}
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {item.check}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${style.badge}`}
                >
                  {item.result}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.detail}
              </p>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
