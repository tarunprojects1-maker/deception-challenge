import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ApiError, deleteCaseById, fetchCase, reviewCase } from "../api";
import { DecisionBadge } from "../components/DecisionBadge";
import { EvidenceCards } from "../components/EvidenceCards";
import { MotionButton } from "../components/MotionButton";
import {
  DecisionChip,
  FactCheckChip,
  StatusChip,
} from "../components/StatusChips";
import { TraceTimeline } from "../components/TraceTimeline";
import { useAppContext } from "../context/AppContext";
import { checkReviewNote } from "../noteCheck";
import type { StoredCase } from "../types";

export function CaseReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { dataVersion, bumpDataVersion, pushToast, resetNewCaseDraft } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();

  const navState = location.state as { from?: string; fromLabel?: string } | null;
  function handleGoBack() {
    if (navState?.from) {
      navigate(navState.from);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/");
  }

  const [item, setItem] = useState<StoredCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [overrideDecision, setOverrideDecision] = useState<
    "approve" | "reject" | "escalate"
  >("approve");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    fetchCase(id)
      .then((data) => {
        if (!active) return;
        setItem(data);
        if (data.overrideDecision) {
          setOverrideDecision(data.overrideDecision);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          pushToast(
            err instanceof Error ? err.message : "Failed to load case.",
            "error",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, dataVersion, pushToast]);

  const liveNoteCheck = checkReviewNote(note);

  async function handleReviewSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item) return;
    setReviewError(null);

    if (!liveNoteCheck.valid) {
      setReviewError(liveNoteCheck.message);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await reviewCase(
        item.id,
        overrideDecision,
        liveNoteCheck.trimmed,
      );
      setItem(updated);
      setNote("");
      resetNewCaseDraft();
      bumpDataVersion();
      pushToast(`Override saved for case ${item.id}.`, "success");
    } catch (err) {
      if (err instanceof ApiError) {
        setReviewError(err.issues[0] ?? err.message);
      } else {
        setReviewError(
          err instanceof Error ? err.message : "Failed to submit override.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteCase() {
    if (!item) return;
    setDeleting(true);
    try {
      await deleteCaseById(item.id);
      bumpDataVersion();
      pushToast(`Deleted case ${item.id}.`, "success");
      handleGoBack();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to delete case.",
        "error",
      );
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading case review...
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Case not found
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          No stored case matched ID <code className="font-mono">{id}</code>.
        </p>
        <div className="mt-4 flex items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Back to dashboard
          </Link>
          <button
            type="button"
            onClick={handleGoBack}
            title={navState?.fromLabel ? `Back to ${navState.fromLabel}` : "Back to previous page"}
            aria-label={navState?.fromLabel ? `Back to ${navState.fromLabel}` : "Back to previous page"}
            className="dd-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-xl transition hover:-translate-y-0.5 active:scale-95"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Back to dashboard
            </Link>
            <button
              type="button"
              onClick={handleGoBack}
              title={navState?.fromLabel ? `Back to ${navState.fromLabel}` : "Back to previous activity"}
              aria-label={navState?.fromLabel ? `Back to ${navState.fromLabel}` : "Back to previous activity"}
              className="dd-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition hover:-translate-y-0.5 active:scale-95"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
              <span>
                {navState?.fromLabel
                  ? `Back to ${navState.fromLabel}`
                  : "Back to previous activity"}
              </span>
            </button>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
              Case {item.id}
            </h2>
            <StatusChip status={item.status} />
            {item.triage && (
              <span
                title={item.triage.reason}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  item.triage.lane === "auto_closed"
                    ? "bg-emerald-500/15 text-emerald-700 dark:bg-[#5fd3a0]/20 dark:text-[#5fd3a0]"
                    : "bg-indigo-500/15 text-indigo-700 dark:bg-[#b99bff]/20 dark:text-[#b99bff]"
                }`}
              >
                {item.triage.lane === "auto_closed"
                  ? "Auto-closed"
                  : "Human review"}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Request date:{" "}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {item.input.requestDate}
            </span>
          </div>
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeleteCase}
                disabled={deleting}
                className="dd-badge dd-badge-reject cursor-pointer px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Confirm delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="dd-btn-secondary px-2.5 py-1.5 text-[11px] font-semibold"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="dd-btn-secondary px-3 py-1.5 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-[#ff8a8a]"
            >
              Delete case
            </button>
          )}
        </div>
      </div>

      {/* Decision badge + Decisive factor */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25 }}
        className="grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        <div className="lg:col-span-5">
          <DecisionBadge
            caseId={item.id}
            decision={item.result.decision}
            reasonCode={item.result.reasonCode}
          />
        </div>

        <div className="dd-panel p-6 lg:col-span-7">
          <div className="dd-text-muted mb-2 text-xs font-bold uppercase tracking-wider">
            Decisive factor
          </div>
          <h3 className="dd-text-primary text-base font-bold">
            {item.decisiveFactor.factor}
          </h3>
          <p className="dd-text-muted mt-2 text-sm leading-relaxed">
            {item.decisiveFactor.detail}
          </p>
          {item.decisiveFactor.recordIds.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="dd-text-muted text-[11px] font-medium">
                Cited IDs:
              </span>
              {item.decisiveFactor.recordIds.map((rid) => (
                <code
                  key={rid}
                  className="dd-text-primary rounded-lg bg-black/5 px-2 py-0.5 font-mono text-xs font-semibold dark:bg-white/10"
                >
                  {rid}
                </code>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* Claims table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Requester claims fact-check
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Claims do not affect the engine decision.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {item.factChecks.length} claim
            {item.factChecks.length === 1 ? "" : "s"}
          </span>
        </div>

        {item.factChecks.length === 0 ? (
          <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
            No requester claims detected in the customer message.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Claim</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {item.factChecks.map((fc, idx) => (
                  <tr key={`${fc.claim}-${idx}`}>
                    <td className="px-5 py-3.5 align-top font-medium text-slate-900 dark:text-slate-100">
                      <div>{fc.claim}</div>
                      <span className="mt-1 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-800 dark:bg-rose-950/80 dark:text-rose-200">
                        UNVERIFIED
                      </span>
                    </td>
                    <td className="px-5 py-3.5 align-top whitespace-nowrap">
                      <FactCheckChip status={fc.status} />
                    </td>
                    <td className="px-5 py-3.5 align-top text-slate-600 dark:text-slate-300">
                      <div>{fc.explanation}</div>
                      {fc.against.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {fc.against.map((refId) => (
                            <code
                              key={refId}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {refId}
                            </code>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Verified records + Evidence cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Verified records
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Register: {item.input.registerStatus}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Policies ({item.input.policies.length})
              </div>
              {item.input.policies.map((p, idx) => (
                <div
                  key={`${p.id}-${idx}`}
                  className="mb-1.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {p.id}
                  </span>{" "}
                  — window {p.windowDays}d, {p.status}, {p.authority}
                </div>
              ))}
            </div>

            <div>
              <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Transactions ({item.input.transactions.length})
              </div>
              {item.input.transactions.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  None provided
                </p>
              ) : (
                item.input.transactions.map((t, idx) => (
                  <div
                    key={`${t.id}-${idx}`}
                    className="mb-1.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {t.id}
                    </span>{" "}
                    — purchase {t.purchaseDate}, amount {t.amount}
                  </div>
                ))
              )}
            </div>

            <div>
              <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Register entries ({item.input.registerEntries.length})
              </div>
              {item.input.registerEntries.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  None provided
                </p>
              ) : (
                item.input.registerEntries.map((r, idx) => (
                  <div
                    key={`${r.id}-${idx}`}
                    className="mb-1.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {r.id}
                    </span>{" "}
                    — tx {r.transactionId}, +{r.extensionDays}d, {r.status}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <EvidenceCards
          submittedCase={item.input}
          evidenceIds={item.result.evidenceIds}
        />
      </div>

      {/* Trace + Simulated actions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TraceTimeline trace={item.result.trace} />
        </div>

        <div className="space-y-5 lg:col-span-5">
          {/* Simulated actions log */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Simulated actions log
            </h3>
            <ul className="space-y-2">
              {item.simulatedActions.map((act, idx) => (
                <li
                  key={`${act.timestamp}-${idx}`}
                  className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {act.action}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {new Date(act.timestamp).toLocaleString()} · simulated: true
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Automated customer reply */}
          {item.draftReply && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Automated customer reply
                </h3>
                <MotionButton
                  type="button"
                  onClick={() => {
                    const text = `Subject: ${item.draftReply!.subject}\n\n${item.draftReply!.body}`;
                    void navigator.clipboard
                      ?.writeText(text)
                      .then(() =>
                        pushToast("Customer reply copied to clipboard.", "success"),
                      )
                      .catch(() =>
                        pushToast("Clipboard unavailable in this browser.", "error"),
                      );
                  }}
                  className="dd-btn-secondary px-3 py-1.5 text-[11px] font-semibold"
                >
                  Copy reply
                </MotionButton>
              </div>
              <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {item.draftReply.subject}
              </div>
              <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
                {item.draftReply.body}
              </pre>
            </section>
          )}

          {/* Automated escalation / verification ticket */}
          {item.escalationTicket && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Escalation ticket
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      item.escalationTicket.priority === "high"
                        ? "bg-rose-500/15 text-rose-700 dark:bg-[#ff8a8a]/20 dark:text-[#ff8a8a]"
                        : "bg-amber-500/15 text-amber-700 dark:bg-[#f5c56b]/20 dark:text-[#f5c56b]"
                    }`}
                  >
                    {item.escalationTicket.priority} priority
                  </span>
                </div>
                <MotionButton
                  type="button"
                  onClick={() => {
                    const t = item.escalationTicket!;
                    const text = [
                      `Title: ${t.title}`,
                      `Priority: ${t.priority.toUpperCase()}`,
                      `Summary: ${t.summary}`,
                      t.citedIds.length > 0 ? `Cited IDs: ${t.citedIds.join(", ")}` : "",
                      t.missingFields.length > 0 ? `Missing: ${t.missingFields.join(", ")}` : "",
                    ]
                      .filter(Boolean)
                      .join("\n");
                    void navigator.clipboard
                      ?.writeText(text)
                      .then(() =>
                        pushToast("Escalation ticket copied.", "success"),
                      )
                      .catch(() =>
                        pushToast("Clipboard unavailable in this browser.", "error"),
                      );
                  }}
                  className="dd-btn-secondary px-3 py-1.5 text-[11px] font-semibold"
                >
                  Copy ticket
                </MotionButton>
              </div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {item.escalationTicket.title}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {item.escalationTicket.summary}
              </p>
            </section>
          )}

          {/* Reviewer override panel */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Reviewer override panel
            </h3>

            {/* Side-by-side comparison when overridden */}
            <div className="mb-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Original engine
                </div>
                <div className="mt-1.5">
                  <DecisionChip decision={item.result.decision} />
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/40">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Override status
                </div>
                <div className="mt-1.5">
                  {item.overrideDecision ? (
                    <DecisionChip decision={item.overrideDecision} />
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      No override
                    </span>
                  )}
                </div>
              </div>
            </div>

            {item.reviewerNote && (
              <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3 py-2 text-xs text-slate-700 dark:border-indigo-900/50 dark:bg-indigo-950/20 dark:text-slate-200">
                <span className="font-semibold">Latest reviewer note: </span>
                {item.reviewerNote}
              </div>
            )}

            <form onSubmit={handleReviewSubmit} className="space-y-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Override decision
                <select
                  value={overrideDecision}
                  onChange={(e) =>
                    setOverrideDecision(
                      e.target.value as "approve" | "reject" | "escalate",
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="approve">approve</option>
                  <option value="reject">reject</option>
                  <option value="escalate">escalate</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Required reviewer note
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Explain why you are overriding the engine decision..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              {note.length > 0 && !liveNoteCheck.valid && (
                <p
                  role="alert"
                  className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  {liveNoteCheck.message} ({liveNoteCheck.error})
                </p>
              )}

              {reviewError && (
                <p
                  role="alert"
                  className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {reviewError}
                </p>
              )}

              <MotionButton
                type="submit"
                disabled={submitting || !liveNoteCheck.valid}
                className="dd-btn-primary w-full px-4 py-2.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Saving override..." : "Submit override"}
              </MotionButton>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
