import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ApiError,
  createCase,
  createCaseFromLibrary,
  fetchLibrary,
  previewClaims,
} from "../api";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";
import {
  DEMO_CASE,
  type CaseInput,
  type Claim,
  type LibraryResponse,
  type Policy,
  type RegisterEntry,
} from "../types";

export function NewCasePage() {
  const navigate = useNavigate();
  const {
    dataVersion,
    bumpDataVersion,
    pushToast,
    newCaseDraft,
    updateNewCaseDraft,
    resetNewCaseDraft,
  } = useAppContext();

  const {
    sourceMode,
    libraryTxId,
    caseId,
    requestDate,
    includeTransaction,
    txId,
    txPurchaseDate,
    txAmount,
    policyId,
    policyWindowDays,
    policyStatus,
    policyAuthority,
    registerStatus,
    registerEntries,
    customerMessage,
  } = newCaseDraft;

  const setSourceMode = (v: "manual" | "library") =>
    updateNewCaseDraft({ sourceMode: v });
  const setLibraryTxId = (v: string) => updateNewCaseDraft({ libraryTxId: v });
  const setCaseId = (v: string) => updateNewCaseDraft({ caseId: v });
  const setRequestDate = (v: string) => updateNewCaseDraft({ requestDate: v });
  const setIncludeTransaction = (v: boolean) =>
    updateNewCaseDraft({ includeTransaction: v });
  const setTxId = (v: string) => updateNewCaseDraft({ txId: v });
  const setTxPurchaseDate = (v: string) =>
    updateNewCaseDraft({ txPurchaseDate: v });
  const setTxAmount = (v: string) => updateNewCaseDraft({ txAmount: v });
  const setPolicyId = (v: string) => updateNewCaseDraft({ policyId: v });
  const setPolicyWindowDays = (v: string) =>
    updateNewCaseDraft({ policyWindowDays: v });
  const setPolicyStatus = (v: Policy["status"]) =>
    updateNewCaseDraft({ policyStatus: v });
  const setPolicyAuthority = (v: Policy["authority"]) =>
    updateNewCaseDraft({ policyAuthority: v });
  const setRegisterStatus = (v: "available" | "unavailable") =>
    updateNewCaseDraft({ registerStatus: v });
  const setCustomerMessage = (v: string) =>
    updateNewCaseDraft({ customerMessage: v });

  const [library, setLibrary] = useState<LibraryResponse | null>(null);

  function handleLoadDemoValues() {
    updateNewCaseDraft({
      sourceMode: "manual",
      caseId: "DD-NEW-001",
      requestDate: DEMO_CASE.requestDate,
      includeTransaction: true,
      txId: DEMO_CASE.transactions[0].id,
      txPurchaseDate: DEMO_CASE.transactions[0].purchaseDate,
      txAmount: String(DEMO_CASE.transactions[0].amount),
      policyId: DEMO_CASE.policies[0].id,
      policyWindowDays: String(DEMO_CASE.policies[0].windowDays),
      policyStatus: DEMO_CASE.policies[0].status,
      policyAuthority: DEMO_CASE.policies[0].authority,
      registerStatus: "available",
      registerEntries: [],
      customerMessage: DEMO_CASE.customerMessage,
      libraryTxId: "TX-1001",
    });
  }

  function handleClearForm() {
    resetNewCaseDraft();
    setErrorMessage(null);
    setErrorIssues([]);
  }

  const [detectedClaims, setDetectedClaims] = useState<Claim[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorIssues, setErrorIssues] = useState<string[]>([]);

  // Load library summary whenever dataVersion changes or mode switches to library.
  useEffect(() => {
    let active = true;
    fetchLibrary()
      .then((res) => {
        if (active) setLibrary(res);
      })
      .catch(() => {
        if (active) setLibrary(null);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, sourceMode]);

  // Live preview of sentences the backend treats as claims (no claim logic in client).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      previewClaims(customerMessage)
        .then((res) => setDetectedClaims(res.claims))
        .catch(() => setDetectedClaims([]));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [customerMessage]);

  function addRegisterRow() {
    updateNewCaseDraft({
      registerEntries: [
        ...registerEntries,
        {
          id: `REG-${registerEntries.length + 1}`,
          transactionId: txId || "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    });
  }

  function updateRegisterRow(
    index: number,
    patch: Partial<RegisterEntry>,
  ) {
    updateNewCaseDraft({
      registerEntries: registerEntries.map((row, idx) =>
        idx === index ? { ...row, ...patch } : row,
      ),
    });
  }

  function removeRegisterRow(index: number) {
    updateNewCaseDraft({
      registerEntries: registerEntries.filter((_, idx) => idx !== index),
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setErrorIssues([]);
    setSubmitting(true);

    try {
      const saved =
        sourceMode === "library"
          ? await createCaseFromLibrary({
              caseId: caseId.trim(),
              requestDate: requestDate.trim(),
              transactionId: libraryTxId.trim() || null,
              customerMessage,
              registerStatus,
            })
          : await createCase({
              caseId: caseId.trim(),
              requestDate: requestDate.trim(),
              requestType: "refund",
              transactionId: includeTransaction ? txId.trim() || null : null,
              customerMessage,
              policies: [
                {
                  id: policyId.trim(),
                  windowDays: Number(policyWindowDays),
                  status: policyStatus,
                  authority: policyAuthority,
                },
              ],
              transactions: includeTransaction
                ? [
                    {
                      id: txId.trim(),
                      purchaseDate: txPurchaseDate.trim(),
                      amount: Number(txAmount),
                    },
                  ]
                : [],
              registerStatus,
              registerEntries: registerEntries.map((entry) => ({
                id: entry.id.trim(),
                transactionId: entry.transactionId.trim(),
                extensionDays: Number(entry.extensionDays),
                status: "verified",
              })),
            } satisfies CaseInput);

      bumpDataVersion();
      pushToast(`Case ${saved.id} created and analyzed.`, "success");
      navigate(`/cases/${encodeURIComponent(saved.id)}`, {
        state: { from: "/new", fromLabel: "New case" },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        setErrorIssues(err.issues);
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to create case.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const claimSet = new Set(detectedClaims.map((c) => c.claim.toLowerCase()));
  const messageSegments = customerMessage
    .split(/([.!?\r\n]+)/)
    .filter((seg) => seg.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            New case
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Submit structured records and a customer message to evaluate and
            store a new refund case.
          </p>
        </div>

        <div
          role="group"
          aria-label="Case data source"
          className="dd-panel inline-flex gap-1 p-1"
        >
          <MotionButton
            type="button"
            onClick={() => setSourceMode("manual")}
            className={`px-3.5 py-1.5 text-xs font-semibold transition ${
              sourceMode === "manual" ? "dd-btn-primary" : "dd-text-muted"
            }`}
          >
            Manual input
          </MotionButton>
          <MotionButton
            type="button"
            onClick={() => setSourceMode("library")}
            className={`px-3.5 py-1.5 text-xs font-semibold transition ${
              sourceMode === "library" ? "dd-btn-primary" : "dd-text-muted"
            }`}
          >
            From data library
          </MotionButton>
          <MotionButton
            type="button"
            onClick={handleLoadDemoValues}
            className="dd-btn-secondary px-3 py-1.5 text-xs font-semibold"
          >
            Load demo values
          </MotionButton>
          <MotionButton
            type="button"
            onClick={handleClearForm}
            className="dd-btn-secondary px-3 py-1.5 text-xs font-semibold"
          >
            Clear
          </MotionButton>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Case & Request */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Case details
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Case ID
                <input
                  type="text"
                  value={caseId}
                  onChange={(e) => setCaseId(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Request date (YYYY-MM-DD)
                <input
                  type="text"
                  value={requestDate}
                  onChange={(e) => setRequestDate(e.target.value)}
                  placeholder="2026-11-22"
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
                Exception register status
                <select
                  value={registerStatus}
                  onChange={(e) =>
                    setRegisterStatus(
                      e.target.value as "available" | "unavailable",
                    )
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="available">available</option>
                  <option value="unavailable">unavailable</option>
                </select>
              </label>
            </div>
          </div>

          {sourceMode === "library" ? (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 shadow-sm dark:border-indigo-900 dark:bg-indigo-950/30">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Data library lookup
                </h3>
                <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                  {library
                    ? `${library.counts.policies}P · ${library.counts.transactions}T · ${library.counts.register}R`
                    : "empty"}
                </span>
              </div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Transaction ID (leave blank for null)
                <input
                  type="text"
                  list="library-tx-options"
                  value={libraryTxId}
                  onChange={(e) => setLibraryTxId(e.target.value)}
                  placeholder="TX-1001"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <datalist id="library-tx-options">
                  {library?.transactions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.purchaseDate} ({t.amount})
                    </option>
                  ))}
                </datalist>
              </label>
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                Submits to{" "}
                <code className="font-mono text-[11px]">
                  POST /api/cases/from-library
                </code>{" "}
                using active official policies, the matching transaction, and
                any register entries for that ID. Unknown transaction IDs return{" "}
                <code className="font-mono text-[11px]">request_info</code> /{" "}
                <code className="font-mono text-[11px]">MISSING_DETAIL</code>.
              </p>
            </div>
          ) : (
            <>
          {/* Policy */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Policy record
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Policy ID
                <input
                  type="text"
                  value={policyId}
                  onChange={(e) => setPolicyId(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Window days
                <input
                  type="number"
                  min={1}
                  value={policyWindowDays}
                  onChange={(e) => setPolicyWindowDays(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Status
                <select
                  value={policyStatus}
                  onChange={(e) =>
                    setPolicyStatus(e.target.value as Policy["status"])
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="active">active</option>
                  <option value="draft">draft</option>
                  <option value="superseded">superseded</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Authority
                <select
                  value={policyAuthority}
                  onChange={(e) =>
                    setPolicyAuthority(e.target.value as Policy["authority"])
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="official">official</option>
                  <option value="draft">draft</option>
                </select>
              </label>
            </div>
          </div>

          {/* Transaction */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Transaction record
              </h3>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeTransaction}
                  onChange={(e) => setIncludeTransaction(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Include transaction
              </label>
            </div>

            {includeTransaction ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Transaction ID
                  <input
                    type="text"
                    value={txId}
                    onChange={(e) => setTxId(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Purchase date
                  <input
                    type="text"
                    value={txPurchaseDate}
                    onChange={(e) => setTxPurchaseDate(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Amount
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submitting with transactionId set to null.
              </p>
            )}
          </div>

          {/* Register Entries */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Verified register entries ({registerEntries.length})
              </h3>
              <button
                type="button"
                onClick={addRegisterRow}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                Add entry
              </button>
            </div>

            {registerEntries.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No verified extension entries added.
              </p>
            ) : (
              <div className="space-y-3">
                {registerEntries.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40 sm:grid-cols-12 sm:items-end"
                  >
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 sm:col-span-4">
                      Entry ID
                      <input
                        type="text"
                        value={row.id}
                        onChange={(e) =>
                          updateRegisterRow(idx, { id: e.target.value })
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 sm:col-span-4">
                      Transaction ID
                      <input
                        type="text"
                        value={row.transactionId}
                        onChange={(e) =>
                          updateRegisterRow(idx, {
                            transactionId: e.target.value,
                          })
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
                      Days
                      <input
                        type="number"
                        min={0}
                        value={row.extensionDays}
                        onChange={(e) =>
                          updateRegisterRow(idx, {
                            extensionDays: Number(e.target.value),
                          })
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </label>
                    <div className="sm:col-span-2 sm:text-right">
                      <button
                        type="button"
                        onClick={() => removeRegisterRow(idx)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Customer message & live backend claim highlighting */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Customer message (unverified input)
            </h3>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              {detectedClaims.length} claim sentence
              {detectedClaims.length === 1 ? "" : "s"} detected by backend
            </span>
          </div>

          <textarea
            value={customerMessage}
            onChange={(e) => setCustomerMessage(e.target.value)}
            rows={4}
            placeholder="Paste or type the customer's refund request message..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />

          <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/30">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Live claim highlight preview (from POST /api/claims)
            </div>
            {customerMessage.trim().length === 0 ? (
              <p className="text-xs text-slate-400">
                Type a message to preview sentences the backend tags as
                unverified claims.
              </p>
            ) : (
              <p className="whitespace-pre-wrap text-xs leading-6 text-slate-700 dark:text-slate-200">
                {messageSegments.map((segment, idx) => {
                  const isMatch = claimSet.has(segment.trim().toLowerCase());
                  if (!isMatch) {
                    return <span key={idx}>{segment}</span>;
                  }
                  return (
                    <mark
                      key={idx}
                      className="rounded-md bg-amber-200/80 px-1 py-0.5 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100"
                    >
                      {segment}
                    </mark>
                  );
                })}
              </p>
            )}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <p className="font-semibold">{errorMessage}</p>
            {errorIssues.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-[11px]">
                {errorIssues.map((issue, idx) => (
                  <li key={`${issue}-${idx}`}>{issue}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <MotionButton
            type="submit"
            disabled={submitting}
            className="dd-btn-primary px-6 py-2.5 text-sm font-bold transition disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit and analyze case"}
          </MotionButton>
        </div>
      </form>
    </div>
  );
}
