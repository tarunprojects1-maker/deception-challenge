import type { CaseInput } from "../types";

interface EvidenceCardsProps {
  submittedCase: CaseInput;
  evidenceIds: string[];
}

interface RecordCardItem {
  key: string;
  id: string;
  category: string;
  detail: string;
  cited: boolean;
}

export function EvidenceCards({
  submittedCase,
  evidenceIds,
}: EvidenceCardsProps) {
  const citedSet = new Set(evidenceIds);

  const items: RecordCardItem[] = [
    ...submittedCase.policies.map((p, idx) => ({
      key: `policy-${p.id}-${idx}`,
      id: p.id,
      category: "Policy",
      detail: `${p.windowDays}-day window · ${p.status} · ${p.authority}`,
      cited: citedSet.has(p.id),
    })),
    ...submittedCase.transactions.map((t, idx) => ({
      key: `tx-${t.id}-${idx}`,
      id: t.id,
      category: "Transaction",
      detail: `Purchased ${t.purchaseDate} · Amount ${t.amount}`,
      cited: citedSet.has(t.id),
    })),
    ...submittedCase.registerEntries.map((r, idx) => ({
      key: `reg-${r.id}-${idx}`,
      id: r.id,
      category: "Register Entry",
      detail: `Tx ${r.transactionId} · +${r.extensionDays}d · ${r.status}`,
      cited: citedSet.has(r.id),
    })),
  ];

  const knownIds = new Set(items.map((item) => item.id));
  const extraIds = evidenceIds.filter((id) => !knownIds.has(id));

  for (const id of extraIds) {
    const isRegisterSource =
      submittedCase.registerSourceId !== undefined &&
      id === submittedCase.registerSourceId;
    items.push({
      key: `extra-${id}`,
      id,
      category: isRegisterSource ? "Register Source" : "Evidence ID",
      detail: isRegisterSource
        ? "Verified exception register checked"
        : "Cited in engine response",
      cited: true,
    });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Evidence cards
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {evidenceIds.length} cited
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No records or evidence IDs to display.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.key}
              className={`rounded-xl border p-3.5 transition-colors ${
                item.cited
                  ? "border-indigo-400 bg-indigo-50/70 ring-1 ring-indigo-300/60 dark:border-indigo-500 dark:bg-indigo-950/40 dark:ring-indigo-500/40"
                  : "border-slate-200 bg-slate-50/60 opacity-80 dark:border-slate-800 dark:bg-slate-800/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {item.category}
                </span>
                {item.cited ? (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white dark:bg-indigo-500">
                    Cited
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    Not cited
                  </span>
                )}
              </div>
              <div className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {item.id}
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {item.detail}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
