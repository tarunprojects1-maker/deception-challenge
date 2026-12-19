import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { fetchAudit } from "../api";
import { DemoBadge } from "../components/StatusChips";
import { useAppContext } from "../context/AppContext";
import type { AuditEntry } from "../types";

export function AuditLogPage() {
  const { dataVersion, includeDemo, toggleIncludeDemo, pushToast } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [caseFilter, setCaseFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAudit(includeDemo)
      .then((list) => {
        if (active) setEntries(list);
      })
      .catch((err) => {
        if (!active) return;
        pushToast(
          err instanceof Error ? err.message : "Failed to load audit log.",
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

  const distinctCaseIds = useMemo(
    () => Array.from(new Set(entries.map((e) => e.caseId))).sort(),
    [entries],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (caseFilter && entry.caseId !== caseFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        entry.caseId.toLowerCase().includes(q) ||
        entry.event.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [entries, caseFilter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Audit log
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Chronological record of evaluations, batches, and reviewer
            overrides.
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

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search event, case ID, or detail..."
          className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        <select
          value={caseFilter}
          onChange={(e) => setCaseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          aria-label="Filter by case ID"
        >
          <option value="">All case IDs</option>
          {distinctCaseIds.map((cid) => (
            <option key={cid} value={cid}>
              {cid}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading audit log...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching audit entries found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Timestamp</th>
                  <th className="px-5 py-3 font-semibold">Case ID</th>
                  <th className="px-5 py-3 font-semibold">Event</th>
                  <th className="px-5 py-3 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((entry, idx) => (
                  <motion.tr
                    key={entry.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, delay: Math.min(idx * 0.04, 0.36) }
                    }
                  >
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(entry.at).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/cases/${encodeURIComponent(entry.caseId)}`}
                          className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {entry.caseId}
                        </Link>
                        {entry.source === "demo" && <DemoBadge />}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {entry.event}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                      {entry.detail}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
