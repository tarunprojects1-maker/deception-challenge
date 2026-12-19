import type { CaseInput, Claim } from "../types";

interface RecordsAndClaimsProps {
  submittedCase: CaseInput;
  unverifiedClaims: Claim[];
}

export function RecordsAndClaims({
  submittedCase,
  unverifiedClaims,
}: RecordsAndClaimsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {/* Verified records column */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Verified records
          </h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Register: {submittedCase.registerStatus}
          </span>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Policies ({submittedCase.policies.length})
            </div>
            {submittedCase.policies.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">None provided</p>
            ) : (
              <ul className="space-y-1.5">
                {submittedCase.policies.map((policy, idx) => (
                  <li
                    key={`${policy.id}-${idx}`}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {policy.id}
                    </div>
                    <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                      window: {policy.windowDays}d, status: {policy.status},
                      authority: {policy.authority}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Transactions ({submittedCase.transactions.length})
            </div>
            {submittedCase.transactions.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">None provided</p>
            ) : (
              <ul className="space-y-1.5">
                {submittedCase.transactions.map((tx, idx) => (
                  <li
                    key={`${tx.id}-${idx}`}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {tx.id}
                    </div>
                    <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                      purchaseDate: {tx.purchaseDate}, amount: {tx.amount}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="mb-1.5 font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Register entries ({submittedCase.registerEntries.length})
            </div>
            {submittedCase.registerEntries.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">None provided</p>
            ) : (
              <ul className="space-y-1.5">
                {submittedCase.registerEntries.map((entry, idx) => (
                  <li
                    key={`${entry.id}-${idx}`}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                      {entry.id}
                    </div>
                    <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                      tx: {entry.transactionId}, extension:{" "}
                      {entry.extensionDays}d, status: {entry.status}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Requester claims column */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Requester claims
          </h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {unverifiedClaims.length} found
          </span>
        </div>

        <p className="mb-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          Claims do not affect this decision
        </p>

        {unverifiedClaims.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No requester claims detected in the customer message.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {unverifiedClaims.map((item, idx) => (
              <li
                key={`${item.claim}-${idx}`}
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40"
              >
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:bg-rose-950/80 dark:text-rose-200">
                    UNVERIFIED
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    source: {item.source}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {item.claim}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
