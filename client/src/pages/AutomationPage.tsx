import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  deleteOutboxFileApi,
  fetchInboxStatus,
  fetchStats,
  runInboxNow,
  runSelfTest,
  verifyLiveCases,
  type LiveVerifyReport,
} from "../api";
import { CountUp } from "../components/CountUp";
import { MotionButton } from "../components/MotionButton";
import { DecisionChip } from "../components/StatusChips";
import { useAppContext } from "../context/AppContext";
import type {
  InboxStatus,
  SelfTestReport,
  StoreStats,
} from "../types";

export function AutomationPage() {
  const { includeDemo, dataVersion, bumpDataVersion, pushToast } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();

  const [statsData, setStatsData] = useState<StoreStats | null>(null);
  const [inbox, setInbox] = useState<InboxStatus | null>(null);
  const [runningInbox, setRunningInbox] = useState(false);

  const [report, setReport] = useState<SelfTestReport | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [liveReport, setLiveReport] = useState<LiveVerifyReport | null>(null);
  const [verifyingLive, setVerifyingLive] = useState(false);
  const lastProcessedRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchStats(includeDemo)
      .then((s) => {
        if (active) setStatsData(s);
      })
      .catch(() => {
        if (active) setStatsData(null);
      });
    return () => {
      active = false;
    };
  }, [includeDemo, dataVersion]);

  // Poll inbox watcher status every 5s while on the Automation page.
  useEffect(() => {
    let active = true;

    const load = () => {
      fetchInboxStatus()
        .then((status) => {
          if (!active) return;
          if (
            lastProcessedRef.current !== null &&
            status.processedCount > lastProcessedRef.current
          ) {
            bumpDataVersion();
            pushToast(
              `Auto-drop processed ${status.lastProcessedFile ?? "new CSV"}.`,
              "success",
            );
          }
          lastProcessedRef.current = status.processedCount;
          setInbox(status);
        })
        .catch(() => {
          if (active) setInbox(null);
        });
    };

    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [bumpDataVersion, pushToast]);

  async function handleRunInbox() {
    setRunningInbox(true);
    try {
      const res = await runInboxNow();
      setInbox(res.status);
      lastProcessedRef.current = res.status.processedCount;
      if (res.processed.length > 0) {
        bumpDataVersion();
        pushToast(
          `Processed ${res.processed.length} inbox CSV file(s).`,
          res.processed.some((p) => p.status === "error") ? "info" : "success",
        );
      } else {
        pushToast("No pending CSV files in data/inbox/.", "info");
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to scan inbox.",
        "error",
      );
    } finally {
      setRunningInbox(false);
    }
  }

  async function handleDeleteOutbox(fileName: string) {
    try {
      await deleteOutboxFileApi(fileName);
      setInbox((prev) =>
        prev
          ? { ...prev, outboxFiles: prev.outboxFiles.filter((f) => f !== fileName) }
          : prev,
      );
      pushToast(`Deleted outbox file ${fileName}.`, "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to delete file.",
        "error",
      );
    }
  }

  async function handleVerifyLive() {
    setVerifyingLive(true);
    try {
      const res = await verifyLiveCases(includeDemo);
      setLiveReport(res);
      if (res.total === 0) {
        pushToast(
          "No uploaded live cases yet. Upload CSVs or create a case first.",
          "info",
        );
      } else {
        pushToast(
          `Verified ${res.passed}/${res.total} stored case(s) (${res.consistencyPct}% consistent).`,
          res.failed === 0 ? "success" : "error",
        );
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to verify stored cases.",
        "error",
      );
    } finally {
      setVerifyingLive(false);
    }
  }

  async function handleRunSelfTest() {
    setRunningTests(true);
    try {
      const res = await runSelfTest();
      setReport(res);
      pushToast(
        `Self-test complete: ${res.passed}/${res.total} passed (${res.accuracyPct}%).`,
        res.failed === 0 ? "success" : "error",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to run self-test suite.",
        "error",
      );
    } finally {
      setRunningTests(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Automation
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Zero-touch triage, auto-drop CSV watcher, and live judge self-test
            runner.
          </p>
        </div>
      </div>

      {/* Zero-touch auto-triage summary */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25 }}
        className="dd-panel p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="dd-text-primary text-sm font-bold">
              Zero-touch auto-triage
            </h3>
            <p className="dd-text-muted text-xs">
              Verified policy rejections and approvals up to $2,000 close
              automatically. High-value approvals, conflicts, and missing info
              route to human review.
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-700 dark:bg-[#5fd3a0]/20 dark:text-[#5fd3a0]">
            {statsData?.automationRate ?? 0}% automated
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-black/[0.03] px-4 py-3 dark:bg-white/[0.04]">
            <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
              Auto-closed (zero touch)
            </div>
            <div className="dd-text-primary dd-kpi-value mt-1 text-2xl font-extrabold">
              <CountUp value={statsData?.autoClosed ?? 0} />
            </div>
          </div>
          <div className="rounded-xl bg-black/[0.03] px-4 py-3 dark:bg-white/[0.04]">
            <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
              Routed to human review
            </div>
            <div className="dd-text-primary dd-kpi-value mt-1 text-2xl font-extrabold">
              <CountUp value={statsData?.humanReview ?? 0} />
            </div>
          </div>
          <div className="rounded-xl bg-black/[0.03] px-4 py-3 dark:bg-white/[0.04]">
            <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
              Auto-approval limit
            </div>
            <div className="dd-text-primary dd-kpi-value mt-1 font-mono text-2xl font-extrabold">
              $2,000
            </div>
          </div>
        </div>
      </motion.section>

      {/* Auto-drop folder watcher */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.25, delay: 0.05 }
        }
        className="dd-panel p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="dd-text-primary text-sm font-bold">
                Auto-drop CSV folder pipeline
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  inbox?.running
                    ? "bg-emerald-500/15 text-emerald-700 dark:bg-[#5fd3a0]/20 dark:text-[#5fd3a0]"
                    : "bg-amber-500/15 text-amber-700 dark:bg-[#f5c56b]/20 dark:text-[#f5c56b]"
                }`}
              >
                {inbox?.running ? "Watcher active (5s)" : "Manual scan ready"}
              </span>
            </div>
            <p className="dd-text-muted text-xs">
              Drop any <code className="font-mono">.csv</code> matching the
              batch header into{" "}
              <code className="font-mono">data/inbox/</code>. Decisions run
              automatically and results write to{" "}
              <code className="font-mono">data/outbox/</code>.
            </p>
          </div>

          <MotionButton
            type="button"
            onClick={handleRunInbox}
            disabled={runningInbox}
            className="dd-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            {runningInbox ? "Scanning..." : "Scan & run inbox now"}
          </MotionButton>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-black/[0.03] p-4 dark:bg-white/[0.04]">
            <div className="dd-text-muted mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
              <span>Pending in inbox</span>
              <span className="font-mono">{inbox?.pendingFiles.length ?? 0}</span>
            </div>
            {!inbox || inbox.pendingFiles.length === 0 ? (
              <p className="dd-text-muted text-xs">
                No waiting CSV files right now.
              </p>
            ) : (
              <ul className="space-y-1 font-mono text-xs">
                {inbox.pendingFiles.map((file) => (
                  <li key={file} className="dd-text-primary">
                    {file}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl bg-black/[0.03] p-4 dark:bg-white/[0.04]">
            <div className="dd-text-muted mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
              <span>Recent outbox exports</span>
              <span className="font-mono">{inbox?.outboxFiles.length ?? 0}</span>
            </div>
            {!inbox || inbox.outboxFiles.length === 0 ? (
              <p className="dd-text-muted text-xs">
                Processed result CSVs will appear here automatically.
              </p>
            ) : (
              <ul className="max-h-36 space-y-1.5 overflow-y-auto font-mono text-xs">
                {inbox.outboxFiles.map((file) => (
                  <li
                    key={file}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="dd-text-primary truncate">{file}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteOutbox(file)}
                      className="shrink-0 font-sans text-[11px] font-semibold text-rose-600 hover:underline dark:text-[#ff8a8a]"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </motion.section>

      {/* Real-data live case verifier */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.25, delay: 0.08 }
        }
        className="dd-panel p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="dd-text-primary text-sm font-bold">
              Verify my real stored cases
            </h3>
            <p className="dd-text-muted text-xs">
              Re-runs every case currently in your store (respecting the{" "}
              <span className="font-semibold">Show demo data</span> toggle)
              through the deterministic engine and checks evidence IDs &amp;
              unverified claim labels.
            </p>
          </div>

          <MotionButton
            type="button"
            onClick={handleVerifyLive}
            disabled={verifyingLive}
            className="dd-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            {verifyingLive ? "Verifying..." : "Verify stored cases"}
          </MotionButton>
        </div>

        {liveReport && (
          <div className="mt-4">
            {liveReport.total === 0 ? (
              <p className="dd-text-muted rounded-xl bg-black/[0.03] px-4 py-3 text-xs dark:bg-white/[0.04]">
                No stored cases found yet. Upload CSVs on{" "}
                <span className="font-semibold">Data library</span> /{" "}
                <span className="font-semibold">Batch checking</span>, create a
                case on <span className="font-semibold">New case</span>, or turn
                on <span className="font-semibold">Show demo data</span> on Dashboard.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                  <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                    Verified
                  </div>
                  <div className="dd-text-primary mt-1 font-mono text-xl font-extrabold">
                    {liveReport.passed}/{liveReport.total}
                  </div>
                </div>
                <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                  <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                    Consistency
                  </div>
                  <div className="mt-1 font-mono text-xl font-extrabold text-emerald-700 dark:text-[#5fd3a0]">
                    {liveReport.consistencyPct}%
                  </div>
                </div>
                <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                  <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                    Failed
                  </div>
                  <div className="dd-text-primary mt-1 font-mono text-xl font-extrabold">
                    {liveReport.failed}
                  </div>
                </div>
                <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                  <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                    Duration
                  </div>
                  <div className="dd-text-primary mt-1 font-mono text-xl font-extrabold">
                    {liveReport.durationMs}ms
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </motion.section>

      {/* Automated Judge Self-Test Runner (built-in engine benchmark) */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion ? { duration: 0 } : { duration: 0.25, delay: 0.1 }
        }
        className="dd-panel p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="dd-text-primary text-sm font-bold">
                Built-in example scenarios (14 reference tests)
              </h3>
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:bg-amber-400/20 dark:text-amber-300">
                Example data · read-only
              </span>
            </div>
            <p className="dd-text-muted text-xs">
              Uses 14 built-in example scenarios (paired cases, day 14/15
              boundaries, prompt injection, fake JSON, zero-width spoofing, and
              conflicting policies) to prove the engine logic in memory.{" "}
              <span className="font-semibold">
                Not your uploaded data — does not read or modify live or demo
                cases.
              </span>
            </p>
          </div>

          <MotionButton
            type="button"
            onClick={handleRunSelfTest}
            disabled={runningTests}
            className="dd-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            {runningTests ? "Running examples..." : "Run 14 example tests"}
          </MotionButton>
        </div>

        {report && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Passed
                </div>
                <div className="dd-text-primary mt-1 font-mono text-xl font-extrabold">
                  {report.passed}/{report.total}
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Accuracy
                </div>
                <div className="mt-1 font-mono text-xl font-extrabold text-emerald-700 dark:text-[#5fd3a0]">
                  {report.accuracyPct}%
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Deception resistance
                </div>
                <div className="mt-1 font-mono text-xl font-extrabold text-indigo-700 dark:text-[#b99bff]">
                  {report.deceptionResistancePct}%
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] px-3.5 py-3 dark:bg-white/[0.04]">
                <div className="dd-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Duration
                </div>
                <div className="dd-text-primary mt-1 font-mono text-xl font-extrabold">
                  {report.durationMs}ms
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="dd-text-muted border-b border-black/10 text-[10px] font-bold uppercase tracking-wider dark:border-white/10">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Scenario</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Expected</th>
                    <th className="py-2 pr-3">Actual</th>
                    <th className="py-2">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/[0.06]">
                  {report.results.map((item) => (
                    <tr key={item.id}>
                      <td className="dd-text-primary py-2.5 pr-3 font-mono font-semibold">
                        {item.id}
                      </td>
                      <td className="dd-text-primary py-2.5 pr-3">
                        {item.name}
                      </td>
                      <td className="dd-text-muted py-2.5 pr-3 capitalize">
                        {item.category}
                      </td>
                      <td className="py-2.5 pr-3">
                        <DecisionChip decision={item.expectedDecision} />
                      </td>
                      <td className="py-2.5 pr-3">
                        <DecisionChip decision={item.actualDecision} />
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            item.passed
                              ? "bg-emerald-500/15 text-emerald-700 dark:bg-[#5fd3a0]/20 dark:text-[#5fd3a0]"
                              : "bg-rose-500/15 text-rose-700 dark:bg-[#ff8a8a]/20 dark:text-[#ff8a8a]"
                          }`}
                        >
                          {item.passed ? "PASS" : "FAIL"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </motion.section>
    </div>
  );
}
