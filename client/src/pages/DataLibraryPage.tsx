import { useEffect, useState, type ChangeEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { fetchLibrary, importCsvs } from "../api";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";
import type {
  CsvRowError,
  LibraryCounts,
  LibraryResponse,
} from "../types";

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
  const [loading, setLoading] = useState(true);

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
    fetchLibrary()
      .then((data) => {
        if (active) setLibrary(data);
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
      pushToast("CSV data validated and saved to data library.", "success");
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
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Data library
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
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
                <div className="mt-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Header: {item.header}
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
          <MotionButton
            type="button"
            onClick={handleUpload}
            disabled={uploading}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
          >
            {uploading ? "Validating & importing..." : "Upload and import CSV"}
          </MotionButton>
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
    </div>
  );
}
