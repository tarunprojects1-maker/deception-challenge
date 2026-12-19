import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { fetchCases, fetchDailySummary, fetchStats } from "../api";
import { CountUp } from "../components/CountUp";
import {
  DecisionChip,
  DemoBadge,
  StatusChip,
} from "../components/StatusChips";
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
  barVar: string;
}> = [
  { key: "approve", label: "Approve", barVar: "var(--dd-approve-bar)" },
  { key: "reject", label: "Reject", barVar: "var(--dd-reject-bar)" },
  { key: "request_info", label: "Request info", barVar: "var(--dd-request-bar)" },
  { key: "escalate", label: "Escalate", barVar: "var(--dd-escalate-bar)" },
];

export function DashboardPage() {
  const { dataVersion, includeDemo, toggleIncludeDemo, pushToast } =
    useAppContext();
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
    fetchDailySummary(summaryDate, includeDemo)
      .then((summary) => {
        if (active) setDailySummary(summary);
      })
      .catch(() => {
        if (active) setDailySummary(null);
      });
    return () => {
      active = false;
    };
  }, [summaryDate, dataVersion, includeDemo]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchStats(includeDemo), fetchCases(undefined, includeDemo)])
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
  }, [dataVersion, includeDemo, pushToast]);

  const kpis: Array<{ label: string; value: number; icon: ReactNode }> = [
    {
      label: "Total cases",
      value: statsData?.total ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M8 12h8M8 8h8M8 16h5" />
        </svg>
      ),
    },
    {
      label: "Approved",
      value: statsData?.byStatus.approved ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      ),
    },
    {
      label: "Rejected",
      value: statsData?.byStatus.rejected ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      ),
    },
    {
      label: "Awaiting info",
      value: statsData?.byStatus.awaiting_info ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    },
    {
      label: "Escalated",
      value: statsData?.byStatus.escalated ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      ),
    },
    {
      label: "Overridden",
      value: statsData?.byStatus.overridden ?? 0,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      ),
    },
  ];

  const totalDecisions = statsData?.total || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Dashboard
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Overview of refund cases, verified outcomes, and recent activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="dd-btn-secondary inline-flex cursor-pointer items-center gap-2 px-3.5 py-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={toggleIncludeDemo}
              className="rounded border-slate-400"
            />
            <span>Show demo data</span>
            {statsData && (
              <span className="dd-text-muted font-mono text-[10px] font-semibold">
                {includeDemo
                  ? `${Math.max(0, statsData.total - (statsData.demoCount ?? 0))} + ${statsData.demoCount ?? 0} = ${statsData.total}`
                  : `${statsData.total} live`}
              </span>
            )}
          </label>

          <Link
            to="/new"
            className="dd-btn-primary dd-header-primary-btn inline-flex items-center px-5 py-2.5 text-xs font-bold transition hover:-translate-y-0.5 active:scale-[0.98]"
          >
            New case
          </Link>
        </div>
      </div>

      {statsData && statsData.demoCount === undefined && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-400/60 bg-amber-500/15 px-5 py-3 text-xs font-semibold text-amber-900 dark:text-[#f5c56b]"
        >
          Stale backend detected on port 3001: demo/live separation and
          automation routes require restarting{" "}
          <code className="font-mono">npm start</code> so the latest server code
          loads.
        </div>
      )}

      {/* KPI tiles with top-left icon boxes */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.25, delay: idx * 0.05 }
            }
            className="dd-panel p-4"
          >
            <div className="dd-icon-box-sm mb-3">{kpi.icon}</div>
            <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
              {kpi.label}
            </div>
            <div className="dd-text-primary dd-kpi-value mt-1.5 text-2xl font-extrabold tracking-tight">
              <CountUp value={kpi.value} />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Zero-touch auto-triage summary strip */}
      {statsData && statsData.automationRate !== undefined && (
        <div className="dd-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono font-bold text-emerald-700 dark:bg-[#5fd3a0]/20 dark:text-[#5fd3a0]">
              {statsData.automationRate}% zero-touch
            </span>
            <span className="dd-text-primary font-semibold">
              {statsData.autoClosed ?? 0} auto-closed
            </span>
            <span className="dd-text-muted">
              · {statsData.humanReview ?? 0} routed to human review
            </span>
          </div>
          <Link
            to="/automation"
            className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Open Automation →
          </Link>
        </div>
      )}

      {/* Today's summary */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.28, delay: 0.1 }
        }
        className="dd-panel p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="dd-text-primary text-sm font-bold">
              Today's summary
            </h3>
            <p className="dd-text-muted text-xs">
              Counts for cases created on {summaryDate} (UTC).
            </p>
          </div>
          <label className="dd-text-muted flex items-center gap-2 text-xs font-medium">
            <span>Date</span>
            <input
              type="date"
              value={summaryDate}
              onChange={(e) => setSummaryDate(e.target.value)}
              className="dd-input px-3 py-1.5 font-mono text-xs"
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
              className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]"
            >
              <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                {tile.label}
              </div>
              <div className="dd-text-primary mt-1 text-lg font-extrabold">
                {tile.value}
              </div>
            </div>
          ))}
        </div>

        {dailySummary && dailySummary.actionNeeded.length > 0 && (
          <div className="mt-4">
            <div className="dd-text-muted mb-2 text-[11px] font-bold uppercase tracking-wider">
              Awaiting info or escalated ({dailySummary.actionNeeded.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {dailySummary.actionNeeded.map((item) => (
                <Link
                  key={item.id}
                  to={`/cases/${encodeURIComponent(item.id)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-black/[0.04] px-3 py-1.5 text-xs transition hover:bg-black/[0.07] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
                >
                  <span className="dd-text-primary font-mono font-semibold">
                    {item.id}
                  </span>
                  {item.source === "demo" && <DemoBadge />}
                  <StatusChip status={item.status} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </motion.section>

      {/* Decision distribution bar chart */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.28, delay: 0.15 }
        }
        className="dd-panel p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="dd-text-primary text-sm font-bold">
            Decision distribution
          </h3>
          <span className="dd-text-muted text-xs">
            {totalDecisions} total engine outcomes
          </span>
        </div>

        <div className="space-y-3.5">
          {DECISION_BAR_META.map((bar) => {
            const count = statsData?.byDecision[bar.key] ?? 0;
            const pct =
              totalDecisions > 0 ? Math.round((count / totalDecisions) * 100) : 0;

            return (
              <div key={bar.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="dd-text-primary font-semibold">
                    {bar.label}
                  </span>
                  <span className="dd-text-muted font-mono">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.08]">
                  <motion.div
                    initial={prefersReducedMotion ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.55, ease: "easeOut" }
                    }
                    className="h-full rounded-full"
                    style={{ backgroundColor: bar.barVar }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* Recent cases */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="dd-text-primary text-sm font-bold">Recent cases</h3>
          <span className="dd-text-muted text-xs">
            Showing {recentCases.length} most recent
          </span>
        </div>

        {loading ? (
          <div className="dd-panel dd-text-muted p-8 text-center text-sm">
            Loading cases...
          </div>
        ) : recentCases.length === 0 ? (
          <div className="dd-panel p-8 text-center">
            <p className="dd-text-primary text-sm font-semibold">
              No live cases yet.
            </p>
            <p className="dd-text-muted mt-1 text-xs">
              Create a new case, upload a batch CSV, or toggle{" "}
              <span className="font-semibold">Show demo data</span> above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentCases.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.25, delay: Math.min(idx * 0.05, 0.4) }
                }
              >
                <Link
                  to={`/cases/${encodeURIComponent(item.id)}`}
                  className="dd-panel block h-full p-4 transition hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="dd-text-primary font-mono text-xs font-bold">
                        {item.id}
                      </span>
                      {item.source === "demo" && <DemoBadge />}
                    </div>
                    <StatusChip status={item.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <DecisionChip decision={item.result.decision} />
                    <span className="dd-text-muted font-mono text-[10px]">
                      {item.result.reasonCode}
                    </span>
                  </div>
                  <p className="dd-text-muted mt-2.5 line-clamp-2 text-xs leading-relaxed">
                    {item.decisiveFactor.factor}
                  </p>
                  <div className="dd-text-muted mt-3 font-mono text-[11px] opacity-80">
                    {item.input.requestDate}
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
