import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { fetchCases } from "../api";
import {
  DecisionChip,
  DemoBadge,
  StatusChip,
} from "../components/StatusChips";
import { useAppContext } from "../context/AppContext";
import type { StoredCase } from "../types";

export function QueuePage() {
  const { dataVersion, includeDemo, toggleIncludeDemo, pushToast } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [items, setItems] = useState<StoredCase[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCases("awaiting_info", includeDemo),
      fetchCases("escalated", includeDemo),
    ])
      .then(([awaiting, escalated]) => {
        if (!active) return;
        const combined = [...escalated, ...awaiting].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        setItems(combined);
      })
      .catch((err) => {
        if (!active) return;
        pushToast(
          err instanceof Error ? err.message : "Failed to load queue.",
          "error",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dataVersion, includeDemo, pushToast]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Review queue
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Cases awaiting more information or escalated due to conflicting
            records.
          </p>
        </div>

        <label className="dd-btn-secondary inline-flex cursor-pointer items-center gap-2 px-3.5 py-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={toggleIncludeDemo}
            className="rounded border-slate-400"
          />
          <span>Include demo data</span>
        </label>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading queue...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Queue is clear.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            No cases currently have status awaiting_info or escalated.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.25, delay: Math.min(idx * 0.06, 0.42) }
              }
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {item.id}
                  </span>
                  {item.source === "demo" && <DemoBadge />}
                  <StatusChip status={item.status} />
                  <DecisionChip decision={item.result.decision} />
                  <code className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {item.result.reasonCode}
                  </code>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.decisiveFactor.detail}
                </p>
              </div>

              <Link
                to={`/cases/${encodeURIComponent(item.id)}`}
                className="dd-btn-primary shrink-0 px-4 py-2 text-xs font-bold transition hover:-translate-y-0.5 active:scale-[0.98]"
              >
                Open
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
