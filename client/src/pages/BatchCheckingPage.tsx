import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ApiError,
  deleteBatchById,
  downloadBatchExportCsv,
  fetchBatch,
  fetchBatches,
  uploadBatch,
} from "../api";
import { MotionButton } from "../components/MotionButton";
import { DecisionChip, StatusChip } from "../components/StatusChips";
import { useAppContext } from "../context/AppContext";
import type {
  BatchErrorRecord,
  BatchRecord,
  Decision,
  StoredCase,
} from "../types";

const REQUIRED_HEADER =
  "caseId,requestDate,transactionId,customerMessage,registerStatus";

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

export function BatchCheckingPage() {
  const { dataVersion, includeDemo, toggleIncludeDemo, bumpDataVersion, pushToast } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();

  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    text: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);

  const [activeBatch, setActiveBatch] = useState<BatchRecord | null>(null);
  const [errors, setErrors] = useState<BatchErrorRecord[]>([]);
  const [results, setResults] = useState<StoredCase[]>([]);
  const [decisionFilter, setDecisionFilter] = useState<"all" | Decision>("all");
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [confirmBatchId, setConfirmBatchId] = useState<string | null>(null);
  const [deletingBatchId, setDeletingBatchId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchBatches(includeDemo)
      .then((list) => {
        if (active) setBatches(list);
      })
      .catch(() => {
        if (active) setBatches([]);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, includeDemo]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setHeaderError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    try {
      const text = await readFileAsText(file);
      setSelectedFile({ name: file.name, text });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to read CSV file.",
        "error",
      );
    }
  }

  async function handleRunBatch() {
    if (!selectedFile) {
      pushToast("Select a requests CSV file first.", "info");
      return;
    }

    setUploading(true);
    setHeaderError(null);
    try {
      const response = await uploadBatch(selectedFile.name, selectedFile.text);
      setActiveBatch(response.batch);
      setErrors(response.errors);
      setResults(response.results);
      setDecisionFilter("all");
      bumpDataVersion();
      pushToast(
        `Batch complete: ${response.batch.validCount} valid, ${response.batch.errorCount} error(s).`,
        response.batch.errorCount > 0 ? "info" : "success",
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setHeaderError(`${err.message}: ${err.issues.join("; ") || err.code}`);
      } else {
        setHeaderError(
          err instanceof Error ? err.message : "Batch upload failed.",
        );
      }
      pushToast("Batch upload failed.", "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteBatch(id: string) {
    setDeletingBatchId(id);
    try {
      const res = await deleteBatchById(id);
      if (activeBatch?.id === id) {
        setActiveBatch(null);
        setErrors([]);
        setResults([]);
      }
      setConfirmBatchId(null);
      bumpDataVersion();
      pushToast(
        `Deleted batch ${id} and ${res.removedCases} case(s).`,
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to delete batch.",
        "error",
      );
    } finally {
      setDeletingBatchId(null);
    }
  }

  async function handleOpenBatch(id: string) {
    try {
      const detail = await fetchBatch(id);
      setActiveBatch(detail);
      setErrors(detail.errors);
      setResults(detail.cases);
      setDecisionFilter("all");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to open batch.",
        "error",
      );
    }
  }

  async function handleDownloadCsv() {
    if (!activeBatch) return;
    try {
      await downloadBatchExportCsv(activeBatch.id);
      pushToast(`Exported batch-${activeBatch.id}.csv`, "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to export CSV.",
        "error",
      );
    }
  }

  const filteredResults = useMemo(() => {
    if (decisionFilter === "all") return results;
    return results.filter((c) => c.result.decision === decisionFilter);
  }, [results, decisionFilter]);

  const filterChips: Array<{ key: "all" | Decision; label: string }> = [
    { key: "all", label: `All (${results.length})` },
    {
      key: "approve",
      label: `Approve (${activeBatch?.countsByDecision.approve ?? 0})`,
    },
    {
      key: "reject",
      label: `Reject (${activeBatch?.countsByDecision.reject ?? 0})`,
    },
    {
      key: "request_info",
      label: `Request info (${activeBatch?.countsByDecision.request_info ?? 0})`,
    },
    {
      key: "escalate",
      label: `Escalate (${activeBatch?.countsByDecision.escalate ?? 0})`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Batch checking
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Upload a CSV of refund requests (up to 2,000 rows) to evaluate all
            valid rows against the loaded data library.
          </p>
        </div>

        <label className="dd-btn-secondary inline-flex cursor-pointer items-center gap-2 px-3.5 py-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={toggleIncludeDemo}
            className="rounded border-slate-400"
          />
          <span>Show demo data</span>
        </label>
      </div>

      {/* Upload box */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Upload requests CSV
          </h3>
          <code className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {REQUIRED_HEADER}
          </code>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="block flex-1 text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700 dark:text-slate-300"
          />
          <MotionButton
            type="button"
            onClick={handleRunBatch}
            disabled={uploading || !selectedFile}
            className="dd-btn-primary px-5 py-2.5 text-xs font-bold transition disabled:opacity-60"
          >
            {uploading ? "Processing batch..." : "Run batch"}
          </MotionButton>
        </div>

        {selectedFile && (
          <p className="mt-2 text-xs text-indigo-700 dark:text-indigo-300">
            Selected: {selectedFile.name}
          </p>
        )}

        {headerError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {headerError}
          </div>
        )}
      </section>

      {/* Active batch summary */}
      {activeBatch && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Batch {activeBatch.id} ({activeBatch.fileName})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Processed {new Date(activeBatch.createdAt).toLocaleString()}
              </p>
            </div>

            <MotionButton
              type="button"
              onClick={handleDownloadCsv}
              className="dd-btn-secondary px-4 py-2 text-xs font-semibold transition"
            >
              Download results CSV
            </MotionButton>
          </div>

          {/* 7 Summary cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: "Rows", value: activeBatch.rowCount },
              { label: "Valid", value: activeBatch.validCount },
              { label: "Errors", value: activeBatch.errorCount },
              {
                label: "Approved",
                value: activeBatch.countsByDecision.approve,
              },
              {
                label: "Rejected",
                value: activeBatch.countsByDecision.reject,
              },
              {
                label: "Request info",
                value: activeBatch.countsByDecision.request_info,
              },
              {
                label: "Escalated",
                value: activeBatch.countsByDecision.escalate,
              },
            ].map((card, idx) => (
              <motion.div
                key={card.label}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.24, delay: idx * 0.06 }
                }
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.label}
                </div>
                <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                  {card.value}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Errors table */}
          {errors.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-sm dark:border-rose-900 dark:bg-slate-900">
              <div className="border-b border-rose-100 bg-rose-50 px-5 py-3 text-xs font-semibold text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200">
                Row errors ({errors.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Line</th>
                      <th className="px-5 py-2.5 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {errors.map((err, idx) => (
                      <tr key={`${err.line}-${idx}`}>
                        <td className="px-5 py-2.5 font-mono font-semibold text-rose-700 dark:text-rose-300">
                          {err.line}
                        </td>
                        <td className="px-5 py-2.5 text-slate-700 dark:text-slate-200">
                          {err.message}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Results table with decision filter chips */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Results
              </h4>
              <div className="flex flex-wrap gap-2">
                {filterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setDecisionFilter(chip.key)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      decisionFilter === chip.key
                        ? "dd-btn-primary"
                        : "dd-btn-secondary"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Case ID</th>
                    <th className="px-5 py-3 font-semibold">Tx ID</th>
                    <th className="px-5 py-3 font-semibold">Decision</th>
                    <th className="px-5 py-3 font-semibold">Reason code</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredResults.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3">
                        <Link
                          to={`/cases/${encodeURIComponent(item.id)}`}
                          className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {item.id}
                        </Link>
                      </td>
                      <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300">
                        {item.input.transactionId ?? "null"}
                      </td>
                      <td className="px-5 py-3">
                        <DecisionChip decision={item.result.decision} />
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {item.result.reasonCode}
                      </td>
                      <td className="px-5 py-3">
                        <StatusChip status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </motion.div>
      )}

      {/* Previous batches */}
      {batches.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent batches
          </h3>
          <div className="space-y-2">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {b.id}
                  </span>{" "}
                  <span className="text-slate-500 dark:text-slate-400">
                    ({b.fileName}) · {b.validCount} valid, {b.errorCount} errors
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenBatch(b.id)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Open
                  </button>
                  {confirmBatchId === b.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteBatch(b.id)}
                        disabled={deletingBatchId === b.id}
                        className="dd-badge dd-badge-reject cursor-pointer px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                      >
                        {deletingBatchId === b.id ? "Deleting..." : "Confirm"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBatchId(null)}
                        className="dd-btn-secondary px-2 py-1 text-[11px] font-semibold"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmBatchId(b.id)}
                      className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-[#ff8a8a]"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
