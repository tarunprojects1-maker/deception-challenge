import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { fetchCases, fetchDailySummary, fetchStats } from "../api";
import { CountUp } from "../components/CountUp";
import { DecisionChip, StatusChip } from "../components/StatusChips";
import { useAppContext } from "../context/AppContext";
import type {
  DailySummary,
  Decision,
  StoredCase,
  StoreStats,
} from "../types";

const DECISION_BAR_META: Array<{
  key: Decision;
  label: string;
  color: string;
}> = [
  { key: "approve", label: "Approve", color: "bg-emerald-500" },
  { key: "reject", label: "Reject", color: "bg-rose-500" },
  { key: "request_info", label: "Request info", color: "bg-amber-500" },
  { key: "escalate", label: "Escalate", color: "bg-purple-500" },
];

export function DashboardPage() {
  const { dataVersion, pushToast } = useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [statsData, setStatsData] = useState<StoreStats | null>(null);
  const [recentCases, setRecentCases] = useState<StoredCase[]>([]);
  const [summaryDate, setSummaryDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchDailySummary(summaryDate)
      .then((summary) => {
        if (active) setDailySummary(summary);
      })
      .catch(() => {
        if (active) setDailySummary(null);
      });
    return () => {
      active = false;
    };
  }, [summaryDate, dataVersion]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchStats(), fetchCases()])
      .then(([s, list]) => {
        if (!active) return;
        setStatsData(s);
        setRecentCases(list.slice(0, 8));
      })
      .catch((err) => {
        if (!active) return;
        pushToast(
          err instanceof Error ? err.message : "Failed to load dashboard data.",
          "error",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, pushToast]);

  const kpis = [
    {
      label: "Total cases",
      value: statsData?.total ?? 0,
      accent: "from-indigo-500 to-violet-500",
    },
    {
      label: "Approved",
      value: statsData?.byStatus.approved ?? 0,
      accent: "from-emerald-500 to-teal-500",
    },
    {
      label: "Rejected",
      value: statsData?.byStatus.rejected ?? 0,
      accent: "from-rose-500 to-red-500",
    },
    {
      label: "Awaiting info",
      value: statsData?.byStatus.awaiting_info ?? 0,
      accent: "from-amber-500 to-orange-500",
    },
    {
      label: "Escalated",
      value: statsData?.byStatus.escalated ?? 0,
      accent: "from-purple-500 to-fuchsia-500",
    },
    {
      label: "Overridden",
      value: statsData?.byStatus.overridden ?? 0,
      accent: "from-sky-500 to-indigo-500",
    },
  ];

  const totalDecisions = statsData?.total || 0;

  return (
    <div className="relative space-y-6">
      <div
        className="dd-animated-bg pointer-events-none fixed inset-0 -z-0"
        aria-hidden="true"
      />
      <div className="relative z-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Overview of refund cases, verified outcomes, and recent activity.
          </p>
        </div>

        <Link
          to="/new"
          className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
        >
          New case
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.28, delay: idx * 0.06 }
            }
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className={`h-1 w-full bg-gradient-to-r ${kpi.accent}`} />
            <div className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {kpi.label}
              </div>
              <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                <CountUp value={kpi.value} />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Today's summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Today's summary
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Counts for cases created on {summaryDate} (UTC).
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span>Date</span>
            <input
              type="date"
              value={summaryDate}
              onChange={(e) => setSummaryDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Total", value: dailySummary?.total ?? 0 },
            { label: "Approve", value: dailySummary?.byDecision.approve ?? 0 },
            { label: "Reject", value: dailySummary?.byDecision.reject ?? 0 },
            {
              label: "Request info",
              value: dailySummary?.byDecision.request_info ?? 0,
            },
            {
              label: "Escalate",
              value: dailySummary?.byDecision.escalate ?? 0,
            },
          ].map((tile) => (
            <div
              key={tile.label}
              className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {tile.label}
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {tile.value}
              </div>
            </div>
          ))}
        </div>

        {dailySummary && dailySummary.actionNeeded.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Awaiting info or escalated ({dailySummary.actionNeeded.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {dailySummary.actionNeeded.map((item) => (
                <Link
                  key={item.id}
                  to={`/cases/${encodeURIComponent(item.id)}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs transition hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {item.id}
                  </span>
                  <StatusChip status={item.status} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Decision distribution bar chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Decision distribution
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {totalDecisions} total engine outcomes
          </span>
        </div>

        <div className="space-y-3">
          {DECISION_BAR_META.map((bar) => {
            const count = statsData?.byDecision[bar.key] ?? 0;
            const pct =
              totalDecisions > 0 ? Math.round((count / totalDecisions) * 100) : 0;

            return (
              <div key={bar.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {bar.label}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.55, ease: "easeOut" }}
                    className={`h-full rounded-full ${bar.color}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent cases */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent cases
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Showing {recentCases.length} most recent
          </span>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading cases...
          </div>
        ) : recentCases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No cases in the store yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Use <span className="font-semibold">Load seed data</span> in the
              sidebar or create a new case.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentCases.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.25, delay: Math.min(idx * 0.06, 0.42) }
                }
              >
                <Link
                  to={`/cases/${encodeURIComponent(item.id)}`}
                  className="block h-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {item.id}
                    </span>
                    <StatusChip status={item.status} />
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <DecisionChip decision={item.result.decision} />
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {item.result.reasonCode}
                    </span>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.decisiveFactor.factor}
                  </p>
                  <div className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">
                    {item.input.requestDate}
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
