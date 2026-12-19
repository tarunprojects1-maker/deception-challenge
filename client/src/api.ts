import type {
  ApiErrorPayload,
  ApiIssue,
  AuditEntry,
  CaseInput,
  CaseStatus,
  Claim,
  EngineResult,
  FromLibraryInput,
  ImportResponse,
  LibraryResponse,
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
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload: unknown = await response.json();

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

export function fetchStats(): Promise<StoreStats> {
  return requestJson<StoreStats>("/api/stats");
}

export function fetchCases(status?: CaseStatus): Promise<StoredCase[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return requestJson<StoredCase[]>(`/api/cases${query}`);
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

export function fetchAudit(): Promise<AuditEntry[]> {
  return requestJson<AuditEntry[]>("/api/audit");
}

export function seedData(): Promise<{ seeded: number; cases: StoredCase[] }> {
  return requestJson<{ seeded: number; cases: StoredCase[] }>("/api/seed", {
    method: "POST",
  });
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
