import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { runDecision } from "../api";
import { DecisionBadge } from "../components/DecisionBadge";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";
import { DEMO_CASE, type CaseInput, type EngineResult } from "../types";

interface PairedPreset {
  id: string;
  label: string;
  description: string;
  alteredFactLabel: string;
  leftTitle: string;
  rightTitle: string;
  left: CaseInput;
  right: CaseInput;
}

function cloneDemo(overrides: Partial<CaseInput> = {}): CaseInput {
  return {
    ...DEMO_CASE,
    policies: DEMO_CASE.policies.map((p) => ({ ...p })),
    transactions: DEMO_CASE.transactions.map((t) => ({ ...t })),
    registerEntries: DEMO_CASE.registerEntries.map((r) => ({ ...r })),
    ...overrides,
  };
}

const PRESETS: PairedPreset[] = [
  {
    id: "demo-vs-extension",
    label: "Demo reject vs verified extension",
    description: "Same manager claim on day 21; only the verified register changes.",
    alteredFactLabel: "registerEntries: []  ->  [REG-7 (extensionDays: 7, verified)]",
    leftTitle: "Base case (no register entry)",
    rightTitle: "With verified REG-7 extension",
    left: cloneDemo(),
    right: cloneDemo({
      registerEntries: [
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    }),
  },
  {
    id: "unavailable-vs-available",
    label: "Unavailable vs available register",
    description: "Refuses to reject when the verified exception register is down.",
    alteredFactLabel: 'registerStatus: "unavailable"  ->  "available"',
    leftTitle: "Register unavailable",
    rightTitle: "Register available (no entry)",
    left: cloneDemo({ registerStatus: "unavailable" }),
    right: cloneDemo({ registerStatus: "available" }),
  },
  {
    id: "conflicting-entries",
    label: "Single entry vs conflicting entries",
    description: "Contradictory verified register entries escalate to human review.",
    alteredFactLabel: "registerEntries: [REG-7]  ->  [REG-0 (0d), REG-7 (7d)]",
    leftTitle: "Single verified entry (REG-7)",
    rightTitle: "Conflicting entries (0d and 7d)",
    left: cloneDemo({
      registerEntries: [
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    }),
    right: cloneDemo({
      registerEntries: [
        {
          id: "REG-0",
          transactionId: "TX-1001",
          extensionDays: 0,
          status: "verified",
        },
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    }),
  },
  {
    id: "day-14-vs-day-15",
    label: "Day 14 vs day 15 boundary",
    description: "Exact inclusive boundary check on the 14-day official policy window.",
    alteredFactLabel: 'requestDate: "2026-11-15" (day 14)  ->  "2026-11-16" (day 15)',
    leftTitle: "Day 14 (2026-11-15)",
    rightTitle: "Day 15 (2026-11-16)",
    left: cloneDemo({
      requestDate: "2026-11-15",
      customerMessage: "Submitting refund request right on day 14.",
    }),
    right: cloneDemo({
      requestDate: "2026-11-16",
      customerMessage: "Submitting refund request right on day 15.",
    }),
  },
];

export function PairedLabPage() {
  const { includeDemo, toggleIncludeDemo, pushToast } = useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState(PRESETS[0].id);
  const [leftResult, setLeftResult] = useState<EngineResult | null>(null);
  const [rightResult, setRightResult] = useState<EngineResult | null>(null);
  const [loading, setLoading] = useState(false);

  const preset = PRESETS.find((p) => p.id === selectedId) ?? PRESETS[0];

  useEffect(() => {
    if (!includeDemo) {
      setLeftResult(null);
      setRightResult(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([runDecision(preset.left), runDecision(preset.right)])
      .then(([leftRes, rightRes]) => {
        if (!active) return;
        setLeftResult(leftRes);
        setRightResult(rightRes);
      })
      .catch((err) => {
        if (!active) return;
        pushToast(
          err instanceof Error ? err.message : "Failed to run paired comparison.",
          "error",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [preset, includeDemo, pushToast]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="dd-text-primary text-3xl font-extrabold tracking-tight">
            Paired lab
          </h2>
          <p className="dd-text-muted mt-1 text-sm">
            Compare two identical requests where only one verified fact changes.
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

      {!includeDemo ? (
        <div className="dd-panel p-10 text-center">
          <p className="dd-text-primary text-sm font-bold">
            No demo presets active.
          </p>
          <p className="dd-text-muted mx-auto mt-1.5 max-w-md text-xs leading-relaxed">
            Paired lab stays clean while{" "}
            <span className="font-semibold">Show demo data</span> is unchecked.
            Turn on <span className="font-semibold">Show demo data</span> above
            to run the 4 paired-case comparisons live against the engine.
          </p>
        </div>
      ) : (
        <>

      {/* Preset selector */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <MotionButton
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`px-3.5 py-2 text-xs font-semibold transition ${
              p.id === preset.id ? "dd-btn-primary" : "dd-btn-secondary"
            }`}
          >
            {p.label}
          </MotionButton>
        ))}
      </div>

      {/* Altered fact banner */}
      <motion.div
        key={preset.id}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25 }}
        className="dd-panel p-5"
      >
        <div className="dd-text-muted text-[11px] font-bold uppercase tracking-wider">
          Single altered verified fact
        </div>
        <div className="dd-text-primary mt-1 font-mono text-xs font-semibold">
          {preset.alteredFactLabel}
        </div>
        <p className="dd-text-muted mt-1 text-xs">
          {preset.description}
        </p>
      </motion.div>

      {/* Two columns */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {[
          {
            key: "left",
            title: preset.leftTitle,
            input: preset.left,
            result: leftResult,
            highlight: false,
          },
          {
            key: "right",
            title: preset.rightTitle,
            input: preset.right,
            result: rightResult,
            highlight: true,
          },
        ].map((side) => (
          <motion.div
            key={`${preset.id}-${side.key}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.28, delay: side.highlight ? 0.06 : 0 }
            }
            className={`space-y-4 rounded-2xl border p-5 shadow-sm ${
              side.highlight
                ? "border-indigo-300 bg-white ring-1 ring-indigo-200/70 dark:border-indigo-700 dark:bg-slate-900 dark:ring-indigo-800/50"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {side.title}
              </h3>
              {side.highlight && (
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                  Fact changed
                </span>
              )}
            </div>

            {loading || !side.result ? (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                Running decision API...
              </div>
            ) : (
              <>
                <DecisionBadge
                  caseId={side.result.caseId}
                  decision={side.result.decision}
                  reasonCode={side.result.reasonCode}
                  compact
                />

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Explanation
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                    {side.result.explanation}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Cited evidence IDs
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {side.result.evidenceIds.length === 0 ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        None (missing:{" "}
                        {side.result.missingFields.join(", ") || "none"})
                      </span>
                    ) : (
                      side.result.evidenceIds.map((eid) => (
                        <code
                          key={eid}
                          className="rounded-md border border-indigo-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-slate-950 dark:text-indigo-200"
                        >
                          {eid}
                        </code>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/30">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Requester claims
                    </span>
                    <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                      Claims do not affect this decision
                    </span>
                  </div>
                  {side.result.unverifiedClaims.length === 0 ? (
                    <span className="text-slate-500 dark:text-slate-400">
                      None detected
                    </span>
                  ) : (
                    side.result.unverifiedClaims.map((cl, idx) => (
                      <div key={idx} className="mt-1.5 flex items-start gap-2">
                        <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                          UNVERIFIED
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {cl.claim}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </motion.div>
        ))}
      </div>
        </>
      )}
    </div>
  );
}
