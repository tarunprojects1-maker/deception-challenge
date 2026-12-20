import { useEffect, useState, type ChangeEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ApiError,
  clearLibraryApi,
  clearLiveCases,
  fetchLibrary,
  fetchStats,
  importCsvs,
  reevaluateFromLibrary,
  removeDemoData,
  seedData,
} from "../api";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";
import type {
  CsvRowError,
  LibraryCounts,
  LibraryResponse,
} from "../types";

const REMOVE_CONFIRM_PHRASE = "REMOVE DEMO DATA";
const DELETE_LIVE_CONFIRM_PHRASE = "DELETE LIVE DATA";

type FileKind = "policies" | "transactions" | "register";

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

export function DataLibraryPage() {
  const { dataVersion, bumpDataVersion, pushToast } = useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [library, setLibrary] = useState<LibraryResponse | null>(null);
  const [demoCount, setDemoCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [dangerOpen, setDangerOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const [removing, setRemoving] = useState(false);
  const [liveCount, setLiveCount] = useState(0);
  const [confirmLiveOpen, setConfirmLiveOpen] = useState(false);
  const [confirmLiveInput, setConfirmLiveInput] = useState("");
  const [removingLive, setRemovingLive] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingKind, setClearingKind] = useState<string | null>(null);
  const [reevaluating, setReevaluating] = useState(false);

  const [selectedFiles, setSelectedFiles] = useState<
    Partial<Record<FileKind, { name: string; text: string }>>
  >({});
  const [uploading, setUploading] = useState(false);
  const [importErrors, setImportErrors] = useState<CsvRowError[]>([]);
  const [lastCounts, setLastCounts] = useState<LibraryCounts | null>(null);
  const [importStatus, setImportStatus] = useState<"idle" | "ok" | "error">(
    "idle",
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchLibrary(), fetchStats(false)])
      .then(([data, stats]) => {
        if (!active) return;
        setLibrary(data);
        setDemoCount(stats.demoCount ?? 0);
        setLiveCount(stats.total ?? 0);
      })
      .catch((err) => {
        if (!active) return;
        pushToast(
          err instanceof Error ? err.message : "Failed to load data library.",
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

  async function handleLoadDemo() {
    setSeeding(true);
    try {
      const res = await seedData();
      bumpDataVersion();
      pushToast(`Loaded ${res.seeded} demo cases.`, "success");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        bumpDataVersion();
        pushToast("Demo data is already loaded.", "info");
      } else {
        pushToast(
          err instanceof Error ? err.message : "Failed to load demo data.",
          "error",
        );
      }
    } finally {
      setSeeding(false);
    }
  }

  async function handleConfirmRemoveDemo() {
    if (confirmInput !== REMOVE_CONFIRM_PHRASE) {
      return;
    }
    setRemoving(true);
    try {
      const res = await removeDemoData(confirmInput);
      setConfirmOpen(false);
      setConfirmInput("");
      bumpDataVersion();
      pushToast(
        `Removed ${res.removedCases} demo case(s). Live data and library were kept.`,
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to remove demo data.",
        "error",
      );
    } finally {
      setRemoving(false);
    }
  }

  async function handleReevaluate() {
    setReevaluating(true);
    try {
      const res = await reevaluateFromLibrary();
      bumpDataVersion();
      pushToast(
        `Re-evaluated ${res.checked} live case(s): ${res.updated} updated against library.`,
        res.updated > 0 ? "success" : "info",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to re-evaluate cases.",
        "error",
      );
    } finally {
      setReevaluating(false);
    }
  }

  async function handleClearLibrary(kind?: FileKind) {
    setClearingKind(kind ?? "all");
    try {
      const updated = await clearLibraryApi(kind);
      setLibrary(updated);
      setConfirmClearAll(false);
      setLastCounts(null);
      bumpDataVersion();
      pushToast(
        kind ? `Cleared ${kind} from data library.` : "Cleared entire data library.",
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to clear library.",
        "error",
      );
    } finally {
      setClearingKind(null);
    }
  }

  async function handleConfirmDeleteLive() {
    if (confirmLiveInput !== DELETE_LIVE_CONFIRM_PHRASE) {
      return;
    }
    setRemovingLive(true);
    try {
      const res = await clearLiveCases(confirmLiveInput);
      setConfirmLiveOpen(false);
      setConfirmLiveInput("");
      bumpDataVersion();
      pushToast(
        `Deleted ${res.removedCases} live case(s) and ${res.removedBatches} batch(es).`,
        "success",
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to delete live cases.",
        "error",
      );
    } finally {
      setRemovingLive(false);
    }
  }

  async function handleFileChange(
    kind: FileKind,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFiles((prev) => {
        const next = { ...prev };
        delete next[kind];
        return next;
      });
      return;
    }

    try {
      const text = await readFileAsText(file);
      setSelectedFiles((prev) => ({
        ...prev,
        [kind]: { name: file.name, text },
      }));
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to read file.",
        "error",
      );
    }
  }

  async function handleUpload() {
    const payload: {
      policies?: string;
      transactions?: string;
      register?: string;
    } = {};

    if (selectedFiles.policies) payload.policies = selectedFiles.policies.text;
    if (selectedFiles.transactions)
      payload.transactions = selectedFiles.transactions.text;
    if (selectedFiles.register) payload.register = selectedFiles.register.text;

    if (Object.keys(payload).length === 0) {
      pushToast("Select at least one CSV file to upload.", "info");
      return;
    }

    setUploading(true);
    setImportErrors([]);
    setImportStatus("idle");

    try {
      const res = await importCsvs(payload);
      setLastCounts(res.data.counts);
      if (!res.ok) {
        setImportStatus("error");
        setImportErrors(res.data.errors ?? []);
        pushToast(
          `Import rejected with ${(res.data.errors ?? []).length} error(s). Library was not changed.`,
          "error",
        );
        return;
      }

      setImportStatus("ok");
      setImportErrors([]);
      bumpDataVersion();
      const updatedCount = res.data.reevaluated?.updated ?? 0;
      pushToast(
        updatedCount > 0
          ? `CSV data saved and ${updatedCount} live case(s) automatically re-evaluated.`
          : "CSV data validated and saved to data library.",
        "success",
      );
    } catch (err) {
      setImportStatus("error");
      pushToast(
        err instanceof Error ? err.message : "Import request failed.",
        "error",
      );
    } finally {
      setUploading(false);
    }
  }

  const uploadMeta: Array<{
    kind: FileKind;
    label: string;
    header: string;
  }> = [
    {
      kind: "policies",
      label: "Policies CSV",
      header: "id,windowDays,status,authority",
    },
    {
      kind: "transactions",
      label: "Transactions CSV",
      header: "id,purchaseDate,amount",
    },
    {
      kind: "register",
      label: "Exception Register CSV",
      header: "id,transactionId,extensionDays,status",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
          Data library
        </h2>
        <p className="dd-text-muted mt-1 text-sm">
          Import validated policy, transaction, and exception-register CSV files
          to evaluate cases against stored records.
        </p>
      </div>

      {/* Upload cards */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Upload CSV files
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {uploadMeta.map((item) => {
            const chosen = selectedFiles[item.kind];
            return (
              <div
                key={item.kind}
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40"
              >
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {item.label}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => handleFileChange(item.kind, e)}
                    className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700 dark:text-slate-300"
                  />
                </label>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    Header: {item.header}
                  </span>
                  {(library?.counts[item.kind] ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleClearLibrary(item.kind)}
                      disabled={clearingKind === item.kind}
                      className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50 dark:text-[#ff8a8a]"
                    >
                      {clearingKind === item.kind
                        ? "Clearing..."
                        : `Clear ${item.kind} (${library?.counts[item.kind]})`}
                    </button>
                  )}
                </div>
                {chosen && (
                  <div className="mt-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                    Selected: {chosen.name}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            All-or-nothing validation: if any file contains an error, nothing is
            saved.
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {((library?.counts.policies ?? 0) +
              (library?.counts.transactions ?? 0) +
              (library?.counts.register ?? 0)) > 0 &&
              (confirmClearAll ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleClearLibrary()}
                    disabled={clearingKind === "all"}
                    className="dd-badge dd-badge-reject cursor-pointer px-3 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {clearingKind === "all" ? "Clearing..." : "Confirm clear all"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="dd-btn-secondary px-3 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="dd-btn-secondary px-4 py-2 text-xs font-semibold text-rose-600 dark:text-[#ff8a8a]"
                >
                  Clear library
                </button>
              ))}
            <MotionButton
              type="button"
              onClick={handleReevaluate}
              disabled={reevaluating}
              className="dd-btn-secondary px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {reevaluating ? "Re-evaluating..." : "Re-evaluate live cases"}
            </MotionButton>
            <MotionButton
              type="button"
              onClick={handleUpload}
              disabled={uploading}
              className="dd-btn-primary px-5 py-2.5 text-xs font-bold transition disabled:opacity-60"
            >
              {uploading ? "Validating & importing..." : "Upload and import CSV"}
            </MotionButton>
          </div>
        </div>

        {lastCounts && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              importStatus === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            }`}
          >
            <div className="font-semibold">
              {importStatus === "error"
                ? "Import failed validation (no changes saved)"
                : "Import succeeded"}
            </div>
            <div className="mt-1 font-mono text-[11px]">
              policies: {lastCounts.policies} · transactions:{" "}
              {lastCounts.transactions} · register: {lastCounts.register}
            </div>
          </motion.div>
        )}

        {importErrors.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-rose-200 dark:border-rose-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-rose-50 text-[11px] uppercase tracking-wider text-rose-800 dark:bg-rose-950/70 dark:text-rose-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">File</th>
                    <th className="px-4 py-2.5 font-semibold">Line</th>
                    <th className="px-4 py-2.5 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100 bg-white dark:divide-rose-950 dark:bg-slate-900">
                  {importErrors.map((err, idx) => (
                    <tr key={`${err.kind}-${err.line}-${idx}`}>
                      <td className="px-4 py-2 font-mono font-semibold text-slate-800 dark:text-slate-100">
                        {err.kind}
                      </td>
                      <td className="px-4 py-2 font-mono text-rose-700 dark:text-rose-300">
                        {err.line}
                      </td>
                      <td className="px-4 py-2 text-slate-700 dark:text-slate-200">
                        {err.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Current library counts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Policies loaded", count: library?.counts.policies ?? 0 },
          {
            label: "Transactions loaded",
            count: library?.counts.transactions ?? 0,
          },
          { label: "Register entries loaded", count: library?.counts.register ?? 0 },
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
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {card.label}
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {loading ? "..." : card.count}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Preview tables */}
      {library && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              Policies ({library.policies.length})
            </div>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Days</th>
                    <th className="px-3 py-2">Status / Auth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {library.policies.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {p.id}
                      </td>
                      <td className="px-3 py-2 font-mono">{p.windowDays}</td>
                      <td className="px-3 py-2">
                        {p.status} / {p.authority}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              Transactions ({library.transactions.length})
            </div>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {library.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {t.id}
                      </td>
                      <td className="px-3 py-2 font-mono">{t.purchaseDate}</td>
                      <td className="px-3 py-2 font-mono">{t.amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              Register entries ({library.register.length})
            </div>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Tx</th>
                    <th className="px-3 py-2">Ext</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {library.register.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {r.id}
                      </td>
                      <td className="px-3 py-2 font-mono">{r.transactionId}</td>
                      <td className="px-3 py-2 font-mono">
                        +{r.extensionDays}d
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Danger zone (collapsed by default) */}
      <section className="dd-panel overflow-hidden">
        <button
          type="button"
          onClick={() => setDangerOpen((prev) => !prev)}
          aria-expanded={dangerOpen}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
        >
          <div>
            <h3 className="dd-text-primary text-sm font-bold">Danger zone</h3>
            <p className="dd-text-muted text-xs">
              Manage optional demo cases separately from live data and this
              library.
            </p>
          </div>
          <span className="dd-text-muted font-mono text-xs font-semibold">
            {dangerOpen ? "Hide" : "Show"}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {dangerOpen && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22 }}
              className="overflow-hidden border-t border-slate-200/60 dark:border-white/10"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                {demoCount === 0 ? (
                  <>
                    <div className="max-w-lg text-xs">
                      <div className="dd-text-primary font-semibold">
                        Load demo data
                      </div>
                      <p className="dd-text-muted mt-1">
                        Adds 12 sample cases tagged as DEMO. Hidden from default
                        views until you turn on Show demo data. Does not
                        modify the data library.
                      </p>
                    </div>
                    <MotionButton
                      type="button"
                      onClick={handleLoadDemo}
                      disabled={seeding}
                      className="dd-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-60"
                    >
                      {seeding ? "Loading..." : "Load demo data"}
                    </MotionButton>
                  </>
                ) : (
                  <>
                    <div className="max-w-lg text-xs">
                      <div className="dd-text-primary font-semibold">
                        Remove demo data ({demoCount} demo case
                        {demoCount === 1 ? "" : "s"})
                      </div>
                      <p className="dd-text-muted mt-1">
                        Deletes only cases tagged as DEMO and their matching
                        audit entries. Live cases and the data library are kept.
                      </p>
                    </div>
                    <MotionButton
                      type="button"
                      onClick={() => {
                        setConfirmInput("");
                        setConfirmOpen(true);
                      }}
                      className="dd-badge dd-badge-reject cursor-pointer px-4 py-2.5 text-xs font-bold"
                    >
                      Remove demo data
                    </MotionButton>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/60 p-5 dark:border-white/10">
                <div className="max-w-lg text-xs">
                  <div className="dd-text-primary font-semibold">
                    Delete all live cases ({liveCount} live case
                    {liveCount === 1 ? "" : "s"})
                  </div>
                  <p className="dd-text-muted mt-1">
                    Permanently deletes all uploaded and manually created live
                    cases, batches, and their audit entries. Demo cases and this
                    library are kept unless cleared separately.
                  </p>
                </div>
                <MotionButton
                  type="button"
                  onClick={() => {
                    setConfirmLiveInput("");
                    setConfirmLiveOpen(true);
                  }}
                  disabled={liveCount === 0}
                  className="dd-badge dd-badge-reject cursor-pointer px-4 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Delete all live cases
                </MotionButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Confirm remove demo dialog */}
      <AnimatePresence>
        {confirmOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-demo-title"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dd-panel w-full max-w-md space-y-4 p-6"
            >
              <div>
                <h3
                  id="remove-demo-title"
                  className="dd-text-primary text-lg font-extrabold"
                >
                  Remove demo data
                </h3>
                <p className="dd-text-muted mt-1.5 text-xs leading-relaxed">
                  This will remove{" "}
                  <span className="dd-text-primary font-bold">
                    {demoCount} demo case{demoCount === 1 ? "" : "s"}
                  </span>{" "}
                  and their matching audit entries. Your live cases and the data
                  library will be kept untouched.
                </p>
              </div>

              <label className="dd-text-muted block text-xs font-semibold">
                Type{" "}
                <code className="dd-text-primary rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
                  {REMOVE_CONFIRM_PHRASE}
                </code>{" "}
                to confirm
                <input
                  type="text"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder={REMOVE_CONFIRM_PHRASE}
                  autoFocus
                  className="dd-input mt-2 w-full px-3.5 py-2 font-mono text-xs"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5">
                <MotionButton
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    setConfirmInput("");
                  }}
                  className="dd-btn-secondary px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={handleConfirmRemoveDemo}
                  disabled={confirmInput !== REMOVE_CONFIRM_PHRASE || removing}
                  className="dd-badge dd-badge-reject cursor-pointer px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {removing ? "Removing..." : "Confirm remove"}
                </MotionButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm delete all live cases dialog */}
      <AnimatePresence>
        {confirmLiveOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-live-title"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dd-panel w-full max-w-md space-y-4 p-6"
            >
              <div>
                <h3
                  id="delete-live-title"
                  className="dd-text-primary text-lg font-extrabold"
                >
                  Delete all live cases
                </h3>
                <p className="dd-text-muted mt-1.5 text-xs leading-relaxed">
                  This will permanently remove{" "}
                  <span className="dd-text-primary font-bold">
                    {liveCount} live case{liveCount === 1 ? "" : "s"}
                  </span>
                  , their batches, and matching audit entries. Demo cases are
                  not affected.
                </p>
              </div>

              <label className="dd-text-muted block text-xs font-semibold">
                Type{" "}
                <code className="dd-text-primary rounded bg-black/10 px-1.5 py-0.5 font-mono dark:bg-white/10">
                  {DELETE_LIVE_CONFIRM_PHRASE}
                </code>{" "}
                to confirm
                <input
                  type="text"
                  value={confirmLiveInput}
                  onChange={(e) => setConfirmLiveInput(e.target.value)}
                  placeholder={DELETE_LIVE_CONFIRM_PHRASE}
                  autoFocus
                  className="dd-input mt-2 w-full px-3.5 py-2 font-mono text-xs"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5">
                <MotionButton
                  type="button"
                  onClick={() => {
                    setConfirmLiveOpen(false);
                    setConfirmLiveInput("");
                  }}
                  className="dd-btn-secondary px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </MotionButton>
                <MotionButton
                  type="button"
                  onClick={handleConfirmDeleteLive}
                  disabled={
                    confirmLiveInput !== DELETE_LIVE_CONFIRM_PHRASE ||
                    removingLive
                  }
                  className="dd-badge dd-badge-reject cursor-pointer px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {removingLive ? "Deleting..." : "Confirm delete"}
                </MotionButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
