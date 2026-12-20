import type {
  ApiErrorPayload,
  ApiIssue,
  AuditEntry,
  BatchDetailResponse,
  BatchRecord,
  BatchUploadResponse,
  CaseInput,
  CaseStatus,
  Claim,
  DailySummary,
  EngineResult,
  FromLibraryInput,
  ImportResponse,
  InboxFileSummary,
  InboxStatus,
  LibraryResponse,
  SelfTestReport,
  StoredCase,
  StoreStats,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

export class ApiError extends Error {
  status: number;
  code: string;
  issues: string[];

  constructor(status: number, code: string, issues: string[] = []) {
    super(`Request failed (${status} ${code})`);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

function formatIssue(issue: ApiIssue | string): string {
  if (typeof issue === "string") {
    return issue;
  }
  const prefix =
    issue.path && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  return `${prefix}${issue.message}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const rawText = await response.text();
  let payload: unknown = null;
  try {
    payload = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new ApiError(
      response.status,
      `HTTP_${response.status}`,
      ["Server returned a non-JSON response."],
    );
  }

  if (!response.ok) {
    const errPayload = payload as ApiErrorPayload;
    const issues = Array.isArray(errPayload?.details)
      ? errPayload.details.map(formatIssue)
      : [];
    throw new ApiError(
      response.status,
      errPayload?.error ?? `HTTP_${response.status}`,
      issues,
    );
  }

  return payload as T;
}

export function fetchStats(includeDemo = false): Promise<StoreStats> {
  const query = includeDemo ? "?include=demo" : "";
  return requestJson<StoreStats>(`/api/stats${query}`);
}

export function fetchCases(
  status?: CaseStatus,
  includeDemo = false,
): Promise<StoredCase[]> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (includeDemo) params.set("include", "demo");
  const qs = params.toString();
  return requestJson<StoredCase[]>(`/api/cases${qs ? `?${qs}` : ""}`);
}

export function fetchCase(id: string): Promise<StoredCase> {
  return requestJson<StoredCase>(`/api/cases/${encodeURIComponent(id)}`);
}

export function createCase(input: CaseInput): Promise<StoredCase> {
  return requestJson<StoredCase>("/api/cases", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function reviewCase(
  id: string,
  decision: "approve" | "reject" | "escalate",
  note: string,
): Promise<StoredCase> {
  return requestJson<StoredCase>(
    `/api/cases/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      body: JSON.stringify({ decision, note }),
    },
  );
}

export function fetchAudit(includeDemo = false): Promise<AuditEntry[]> {
  const query = includeDemo ? "?include=demo" : "";
  return requestJson<AuditEntry[]>(`/api/audit${query}`);
}

export function seedData(): Promise<{ seeded: number; cases: StoredCase[] }> {
  return requestJson<{ seeded: number; cases: StoredCase[] }>("/api/seed", {
    method: "POST",
  });
}

export function removeDemoData(
  confirm: string,
): Promise<{ removedCases: number; removedAudit: number }> {
  return requestJson<{ removedCases: number; removedAudit: number }>(
    "/api/seed/remove-demo",
    {
      method: "POST",
      body: JSON.stringify({ confirm }),
    },
  );
}

export function runDecision(input: CaseInput): Promise<EngineResult> {
  return requestJson<EngineResult>("/api/deception-challenge", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function previewClaims(message: string): Promise<{ claims: Claim[] }> {
  return requestJson<{ claims: Claim[] }>("/api/claims", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function fetchLibrary(): Promise<LibraryResponse> {
  return requestJson<LibraryResponse>("/api/library");
}

export async function importCsvs(payload: {
  policies?: string;
  transactions?: string;
  register?: string;
}): Promise<{ ok: boolean; status: number; data: ImportResponse }> {
  const response = await fetch(`${API_BASE}/api/import`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as ImportResponse;
  return { ok: response.ok, status: response.status, data };
}

export function createCaseFromLibrary(
  payload: FromLibraryInput,
): Promise<StoredCase> {
  return requestJson<StoredCase>("/api/cases/from-library", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function checkSession(): Promise<{
  authenticated: boolean;
  username: string;
}> {
  return requestJson<{ authenticated: boolean; username: string }>("/api/me");
}

export function loginRequest(
  username: string,
  password: string,
): Promise<{ authenticated: boolean; username: string }> {
  return requestJson<{ authenticated: boolean; username: string }>(
    "/api/login",
    {
      method: "POST",
      body: JSON.stringify({ username, password }),
    },
  );
}

export function logoutRequest(): Promise<{ authenticated: boolean }> {
  return requestJson<{ authenticated: boolean }>("/api/logout", {
    method: "POST",
  });
}

export function uploadBatch(
  fileName: string,
  csv: string,
): Promise<BatchUploadResponse> {
  return requestJson<BatchUploadResponse>("/api/batches", {
    method: "POST",
    body: JSON.stringify({ fileName, csv }),
  });
}

export function fetchBatches(includeDemo = false): Promise<BatchRecord[]> {
  const query = includeDemo ? "?include=demo" : "";
  return requestJson<BatchRecord[]>(`/api/batches${query}`);
}

export function fetchBatch(id: string): Promise<BatchDetailResponse> {
  return requestJson<BatchDetailResponse>(
    `/api/batches/${encodeURIComponent(id)}`,
  );
}

export async function downloadBatchExportCsv(id: string): Promise<void> {
  const response = await fetch(
    `${API_BASE}/api/batches/${encodeURIComponent(id)}/export.csv`,
    { credentials: "include" },
  );
  if (!response.ok) {
    throw new Error(`Export failed (${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `batch-${id}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function fetchDailySummary(
  date?: string,
  includeDemo = false,
): Promise<DailySummary> {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (includeDemo) params.set("include", "demo");
  const qs = params.toString();
  return requestJson<DailySummary>(`/api/summary${qs ? `?${qs}` : ""}`);
}

export function fetchInboxStatus(): Promise<InboxStatus> {
  return requestJson<InboxStatus>("/api/automation/inbox");
}

export function runInboxNow(): Promise<{
  processed: InboxFileSummary[];
  status: InboxStatus;
}> {
  return requestJson<{ processed: InboxFileSummary[]; status: InboxStatus }>(
    "/api/automation/inbox/run",
    { method: "POST" },
  );
}

export function runSelfTest(): Promise<SelfTestReport> {
  return requestJson<SelfTestReport>("/api/automation/self-test", {
    method: "POST",
  });
}

export interface LiveVerifyReport {
  total: number;
  passed: number;
  failed: number;
  consistencyPct: number;
  durationMs: number;
  ranAt: string;
  results: Array<{
    id: string;
    decision: import("./types").Decision;
    reasonCode: import("./types").ReasonCode;
    deterministicMatch: boolean;
    evidenceValid: boolean;
    claimsUnverifiedOnly: boolean;
    passed: boolean;
  }>;
}

export function verifyLiveCases(includeDemo = false): Promise<LiveVerifyReport> {
  const query = includeDemo ? "?include=demo" : "";
  return requestJson<LiveVerifyReport>(`/api/automation/verify-live${query}`, {
    method: "POST",
  });
}

export function deleteCaseById(
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/cases/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export function deleteBatchById(
  id: string,
): Promise<{ deleted: boolean; removedCases: number }> {
  return requestJson<{ deleted: boolean; removedCases: number }>(
    `/api/batches/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export function clearLibraryApi(
  kind?: "policies" | "transactions" | "register",
): Promise<LibraryResponse> {
  const query = kind ? `?kind=${kind}` : "";
  return requestJson<LibraryResponse>(`/api/library${query}`, {
    method: "DELETE",
  });
}

export function clearLiveCases(
  confirm: string,
): Promise<{ removedCases: number; removedBatches: number; removedAudit: number }> {
  return requestJson<{
    removedCases: number;
    removedBatches: number;
    removedAudit: number;
  }>("/api/cases/clear-live", {
    method: "POST",
    body: JSON.stringify({ confirm }),
  });
}

export function reevaluateFromLibrary(): Promise<{
  checked: number;
  updated: number;
}> {
  return requestJson<{ checked: number; updated: number }>(
    "/api/cases/reevaluate-from-library",
    { method: "POST" },
  );
}

export function deleteOutboxFileApi(
  fileName: string,
): Promise<{ deleted: boolean; fileName: string }> {
  return requestJson<{ deleted: boolean; fileName: string }>(
    `/api/automation/outbox/${encodeURIComponent(fileName)}`,
    { method: "DELETE" },
  );
}
