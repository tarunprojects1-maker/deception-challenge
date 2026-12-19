import { useRef, useState } from "react";
import { ActionLog } from "./components/ActionLog";
import { DecisionBadge } from "./components/DecisionBadge";
import { EvidenceCards } from "./components/EvidenceCards";
import { RecordsAndClaims } from "./components/RecordsAndClaims";
import { TraceTimeline } from "./components/TraceTimeline";
import {
  DEMO_CASE,
  SIMULATED_ACTION_LABELS,
  type ActionLogEntry,
  type ApiErrorPayload,
  type ApiIssue,
  type CaseInput,
  type EngineResult,
} from "./types";

const API_URL = "http://localhost:3001/api/deception-challenge";

function buildDemoJson(): string {
  return JSON.stringify(DEMO_CASE, null, 2);
}

function buildVerifiedExtensionPresetJson(): string {
  const preset: CaseInput = {
    ...DEMO_CASE,
    registerEntries: [
      {
        id: "REG-7",
        transactionId: "TX-1001",
        extensionDays: 7,
        status: "verified",
      },
    ],
  };
  return JSON.stringify(preset, null, 2);
}

function formatIssue(issue: ApiIssue | string): string {
  if (typeof issue === "string") {
    return issue;
  }
  const pathText =
    issue.path && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  return `${pathText}${issue.message}`;
}

export function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [jsonText, setJsonText] = useState<string>(buildDemoJson);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorIssues, setErrorIssues] = useState<string[]>([]);
  const [submittedCase, setSubmittedCase] = useState<CaseInput | null>(null);
  const [result, setResult] = useState<EngineResult | null>(null);
  const [actionLog, setActionLog] = useState<ActionLogEntry[]>([]);
  const nextLogIdRef = useRef(1);

  function handleLoadDemo() {
    setJsonText(buildDemoJson());
    setErrorMessage(null);
    setErrorIssues([]);
  }

  function handleLoadExtensionPreset() {
    setJsonText(buildVerifiedExtensionPresetJson());
    setErrorMessage(null);
    setErrorIssues([]);
  }

  async function handleRunDecision() {
    setErrorMessage(null);
    setErrorIssues([]);

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(jsonText);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON",
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(parsedBody),
      });

      const payload: unknown = await response.json();

      if (!response.ok) {
        const errPayload = payload as ApiErrorPayload;
        const code = errPayload?.error ?? `HTTP_${response.status}`;
        setErrorMessage(`Request failed (${response.status} ${code})`);
        if (Array.isArray(errPayload?.details)) {
          setErrorIssues(errPayload.details.map(formatIssue));
        }
        return;
      }

      const engineResult = payload as EngineResult;
      const casePayload = parsedBody as CaseInput;

      setSubmittedCase(casePayload);
      setResult(engineResult);

      const logEntry: ActionLogEntry = {
        id: nextLogIdRef.current++,
        timestamp: new Date().toLocaleTimeString(),
        caseId: engineResult.caseId,
        decision: engineResult.decision,
        message: SIMULATED_ACTION_LABELS[engineResult.decision],
      };
      setActionLog((prev) => [logEntry, ...prev]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Network error: ${err.message}`
          : "Network error reaching decision API",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {/* Header */}
          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Decision Desk
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Deception Challenge refund review interface
              </p>
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-pressed={darkMode}
            >
              {darkMode ? (
                <>
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                  </svg>
                  <span>Light mode</span>
                </>
              ) : (
                <>
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                  </svg>
                  <span>Dark mode</span>
                </>
              )}
            </button>
          </header>

          {/* Two-panel layout (stacked under 768px) */}
          <main className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            {/* Left Panel: JSON Input & Controls */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Case payload (JSON)
                </h2>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  POST /api/deception-challenge
                </span>
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Load demo case
                </button>
                <button
                  type="button"
                  onClick={handleLoadExtensionPreset}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Load verified extension preset
                </button>
              </div>

              <label htmlFor="case-json-input" className="sr-only">
                Case JSON input
              </label>
              <textarea
                id="case-json-input"
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                rows={22}
                spellCheck={false}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 shadow-inner outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
              />

              <div className="mt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleRunDecision}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {loading ? "Running..." : "Run decision"}
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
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
            </section>

            {/* Right Panel: Decision Output */}
            <section className="space-y-5">
              {!result || !submittedCase ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                    Ready to review
                  </h2>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Click <span className="font-medium">Run decision</span> to
                    submit the case payload to the decision engine and inspect
                    verified records, unverified claims, evidence cards, and the
                    execution trace.
                  </p>
                </div>
              ) : (
                <>
                  <DecisionBadge
                    caseId={result.caseId}
                    decision={result.decision}
                    reasonCode={result.reasonCode}
                  />

                  <RecordsAndClaims
                    submittedCase={submittedCase}
                    unverifiedClaims={result.unverifiedClaims}
                  />

                  <EvidenceCards
                    submittedCase={submittedCase}
                    evidenceIds={result.evidenceIds}
                  />

                  {result.missingFields.length > 0 && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm dark:border-amber-900/70 dark:bg-amber-950/30">
                      <h3 className="mb-2.5 text-sm font-semibold text-amber-900 dark:text-amber-200">
                        Missing fields
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {result.missingFields.map((field) => (
                          <span
                            key={field}
                            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-mono text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                          >
                            {field}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Reviewer explanation
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {result.explanation}
                    </p>
                  </div>

                  <ActionLog entries={actionLog} />

                  <TraceTimeline trace={result.trace} />
                </>
              )}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
