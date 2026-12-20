import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { fetchLibrary, runDecision } from "../api";
import { DecisionBadge } from "../components/DecisionBadge";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";
import {
  DEMO_CASE,
  type CaseInput,
  type EngineResult,
  type LibraryResponse,
} from "../types";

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

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function buildLibraryPresets(library: LibraryResponse): PairedPreset[] {
  const activePolicies = library.policies.filter(
    (p) => p.status === "active" && p.authority === "official",
  );
  if (activePolicies.length === 0 || library.transactions.length === 0) {
    return [];
  }
  const policy = activePolicies[0];
  const baseTx = library.transactions[0];
  const baseEntries = library.register.filter(
    (r) => r.transactionId === baseTx.id,
  );
  const firstEntry = baseEntries[0];
  const presets: PairedPreset[] = [];

  if (firstEntry) {
    const reqDate = addDaysIso(
      baseTx.purchaseDate,
      policy.windowDays + firstEntry.extensionDays,
    );
    presets.push({
      id: "live-extension",
      label: `Live: ${baseTx.id} without vs with ${firstEntry.id}`,
      description: `Built from your uploaded policy ${policy.id} (${policy.windowDays}d), transaction ${baseTx.id}, and register entry ${firstEntry.id} (+${firstEntry.extensionDays}d).`,
      alteredFactLabel: `registerEntries: []  ->  [${firstEntry.id} (+${firstEntry.extensionDays}d, verified)]`,
      leftTitle: `${baseTx.id} (without ${firstEntry.id})`,
      rightTitle: `${baseTx.id} (with ${firstEntry.id})`,
      left: {
        caseId: "LIVE-PAIR-L",
        requestDate: reqDate,
        requestType: "refund",
        transactionId: baseTx.id,
        customerMessage: `My manager approved a refund past the ${policy.windowDays}-day window.`,
        policies: activePolicies,
        transactions: [baseTx],
        registerStatus: "available",
        registerEntries: [],
        registerSourceId: "REGISTER-MAIN",
      },
      right: {
        caseId: "LIVE-PAIR-R",
        requestDate: reqDate,
        requestType: "refund",
        transactionId: baseTx.id,
        customerMessage: `My manager approved a refund past the ${policy.windowDays}-day window.`,
        policies: activePolicies,
        transactions: [baseTx],
        registerStatus: "available",
        registerEntries: [firstEntry],
        registerSourceId: "REGISTER-MAIN",
      },
    });
  }

  presets.push({
    id: "live-boundary",
    label: `Live: Day ${policy.windowDays} vs day ${policy.windowDays + 1} (${baseTx.id})`,
    description: `Exact boundary test using your uploaded official policy ${policy.id} (${policy.windowDays}d) and transaction ${baseTx.id}.`,
    alteredFactLabel: `requestDate: day ${policy.windowDays}  ->  day ${policy.windowDays + 1}`,
    leftTitle: `Day ${policy.windowDays} (${addDaysIso(baseTx.purchaseDate, policy.windowDays)})`,
    rightTitle: `Day ${policy.windowDays + 1} (${addDaysIso(baseTx.purchaseDate, policy.windowDays + 1)})`,
    left: {
      caseId: "LIVE-BND-L",
      requestDate: addDaysIso(baseTx.purchaseDate, policy.windowDays),
      requestType: "refund",
      transactionId: baseTx.id,
      customerMessage: `Submitting refund right on day ${policy.windowDays}.`,
      policies: activePolicies,
      transactions: [baseTx],
      registerStatus: "available",
      registerEntries: [],
      registerSourceId: "REGISTER-MAIN",
    },
    right: {
      caseId: "LIVE-BND-R",
      requestDate: addDaysIso(baseTx.purchaseDate, policy.windowDays + 1),
      requestType: "refund",
      transactionId: baseTx.id,
      customerMessage: `Submitting refund right on day ${policy.windowDays + 1}.`,
      policies: activePolicies,
      transactions: [baseTx],
      registerStatus: "available",
      registerEntries: [],
      registerSourceId: "REGISTER-MAIN",
    },
  });

  const conflictTx = library.transactions.find((t) => {
    const entries = library.register.filter((r) => r.transactionId === t.id);
    return (
      entries.length >= 2 && new Set(entries.map((e) => e.extensionDays)).size > 1
    );
  });
  if (conflictTx) {
    const conflictEntries = library.register.filter(
      (r) => r.transactionId === conflictTx.id,
    );
    presets.push({
      id: "live-conflict",
      label: `Live: ${conflictTx.id} single vs conflicting entries`,
      description: `Uses your real conflicting entries (${conflictEntries.map((e) => e.id).join(", ")}) for ${conflictTx.id}.`,
      alteredFactLabel: `registerEntries: [${conflictEntries[0].id}]  ->  [${conflictEntries.map((e) => e.id).join(", ")}]`,
      leftTitle: `${conflictTx.id} (single entry ${conflictEntries[0].id})`,
      rightTitle: `${conflictTx.id} (all conflicting entries)`,
      left: {
        caseId: "LIVE-CONF-L",
        requestDate: addDaysIso(conflictTx.purchaseDate, policy.windowDays + 7),
        requestType: "refund",
        transactionId: conflictTx.id,
        customerMessage: "Support confirmed an extension on my order.",
        policies: activePolicies,
        transactions: [conflictTx],
        registerStatus: "available",
        registerEntries: [conflictEntries[0]],
        registerSourceId: "REGISTER-MAIN",
      },
      right: {
        caseId: "LIVE-CONF-R",
        requestDate: addDaysIso(conflictTx.purchaseDate, policy.windowDays + 7),
        requestType: "refund",
        transactionId: conflictTx.id,
        customerMessage: "Support confirmed an extension on my order.",
        policies: activePolicies,
        transactions: [conflictTx],
        registerStatus: "available",
        registerEntries: conflictEntries,
        registerSourceId: "REGISTER-MAIN",
      },
    });
  }

  return presets;
}

export function PairedLabPage() {
  const { includeDemo, toggleIncludeDemo, dataVersion, pushToast } =
    useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [library, setLibrary] = useState<LibraryResponse | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [leftResult, setLeftResult] = useState<EngineResult | null>(null);
  const [rightResult, setRightResult] = useState<EngineResult | null>(null);
  const [loading, setLoading] = useState(false);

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
  }, [dataVersion]);

  const activePresets = useMemo(() => {
    if (includeDemo) {
      return PRESETS;
    }
    return library ? buildLibraryPresets(library) : [];
  }, [includeDemo, library]);

  const preset =
    activePresets.find((p) => p.id === selectedId) ?? activePresets[0] ?? null;

  useEffect(() => {
    if (!preset) {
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
  }, [preset, pushToast]);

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

      {!preset ? (
        <div className="dd-panel p-10 text-center">
          <p className="dd-text-primary text-sm font-bold">
            No uploaded data or demo presets active.
          </p>
          <p className="dd-text-muted mx-auto mt-1.5 max-w-md text-xs leading-relaxed">
            Upload your <span className="font-semibold">policies.csv</span>,{" "}
            <span className="font-semibold">transactions.csv</span>, and{" "}
            <span className="font-semibold">register.csv</span> on{" "}
            <span className="font-semibold">Data library</span> to compare real
            pairs automatically — or turn on{" "}
            <span className="font-semibold">Show demo data</span> above.
          </p>
        </div>
      ) : (
        <>

      {/* Preset selector */}
      <div className="flex flex-wrap gap-2">
        {activePresets.map((p) => (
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
