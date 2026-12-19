import type { ActionLogEntry } from "../types";

interface ActionLogProps {
  entries: ActionLogEntry[];
}

export function ActionLog({ entries }: ActionLogProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Simulated action log
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {entries.length} {entries.length === 1 ? "event" : "events"}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No simulated actions recorded yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {entry.timestamp}
                </span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {entry.caseId}
                </span>
                <span className="text-slate-800 dark:text-slate-100">
                  {entry.message}
                </span>
              </div>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                {entry.decision}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
