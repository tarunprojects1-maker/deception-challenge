import fs from "node:fs";
import path from "node:path";
import type { CaseInput, Decision, EngineResult } from "../shared/types";
import type {
  DecisiveFactor,
  FactCheck,
  SimulatedAction,
} from "./analysis";

export type CaseStatus =
  | "open"
  | "approved"
  | "rejected"
  | "escalated"
  | "awaiting_info"
  | "overridden";

export const CASE_STATUSES: readonly CaseStatus[] = [
  "open",
  "approved",
  "rejected",
  "escalated",
  "awaiting_info",
  "overridden",
];

export interface StoredCase {
  id: string;
  input: CaseInput;
  result: EngineResult;
  factChecks: FactCheck[];
  decisiveFactor: DecisiveFactor;
  simulatedActions: SimulatedAction[];
  status: CaseStatus;
  batchId?: string | null;
  reviewerNote: string | null;
  overrideDecision: "approve" | "reject" | "escalate" | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchErrorRecord {
  line: number;
  message: string;
}

export interface BatchRecord {
  id: string;
  createdAt: string;
  fileName: string;
  rowCount: number;
  validCount: number;
  errorCount: number;
  caseIds: string[];
  errors: BatchErrorRecord[];
  countsByDecision: Record<Decision, number>;
}

export interface DailySummary {
  date: string;
  total: number;
  byStatus: Record<CaseStatus, number>;
  byDecision: Record<Decision, number>;
  actionNeeded: StoredCase[];
}

export interface AuditEntry {
  id: string;
  at: string;
  caseId: string;
  event: string;
  detail: string;
}

export interface StoreStats {
  total: number;
  byStatus: Record<CaseStatus, number>;
  byDecision: Record<Decision, number>;
}

interface StoreData {
  cases: StoredCase[];
  audit: AuditEntry[];
  batches: BatchRecord[];
}

let activeStorePath = path.resolve(process.cwd(), "data/store.json");
let auditCounter = 1;

export function setStorePath(filePath: string): void {
  activeStorePath = path.resolve(filePath);
}

export function getStorePath(): string {
  return activeStorePath;
}

function emptyStore(): StoreData {
  return { cases: [], audit: [], batches: [] };
}

function ensureStoreFile(): void {
  const dir = path.dirname(activeStorePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(activeStorePath)) {
    writeStore(emptyStore());
  }
}

function readStore(): StoreData {
  ensureStoreFile();
  const raw = fs.readFileSync(activeStorePath, "utf8").trim();
  if (!raw) {
    return emptyStore();
  }
  const parsed = JSON.parse(raw) as Partial<StoreData>;
  return {
    cases: Array.isArray(parsed.cases) ? parsed.cases : [],
    audit: Array.isArray(parsed.audit) ? parsed.audit : [],
    batches: Array.isArray(parsed.batches) ? parsed.batches : [],
  };
}

function writeStore(data: StoreData): void {
  const dir = path.dirname(activeStorePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${activeStorePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, activeStorePath);
}

export function statusFromDecision(decision: Decision): CaseStatus {
  switch (decision) {
    case "approve":
      return "approved";
    case "reject":
      return "rejected";
    case "escalate":
      return "escalated";
    case "request_info":
      return "awaiting_info";
  }
}

export function resetStore(): void {
  writeStore(emptyStore());
}

export function listCases(statusFilter?: CaseStatus): StoredCase[] {
  const data = readStore();
  const filtered = statusFilter
    ? data.cases.filter((c) => c.status === statusFilter)
    : data.cases;

  return [...filtered]
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const cmp = b.item.createdAt.localeCompare(a.item.createdAt);
      return cmp !== 0 ? cmp : b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

export function getCase(id: string): StoredCase | undefined {
  const data = readStore();
  return data.cases.find((c) => c.id === id);
}

export function saveCase(newCase: StoredCase): StoredCase {
  const data = readStore();
  const existingIndex = data.cases.findIndex((c) => c.id === newCase.id);
  if (existingIndex >= 0) {
    data.cases[existingIndex] = newCase;
  } else {
    data.cases.push(newCase);
  }
  writeStore(data);
  return newCase;
}

export function updateCase(
  id: string,
  patch: Partial<Omit<StoredCase, "id" | "createdAt">>,
): StoredCase | undefined {
  const data = readStore();
  const index = data.cases.findIndex((c) => c.id === id);
  if (index === -1) {
    return undefined;
  }
  const updated: StoredCase = {
    ...data.cases[index],
    ...patch,
    id: data.cases[index].id,
    createdAt: data.cases[index].createdAt,
  };
  data.cases[index] = updated;
  writeStore(data);
  return updated;
}

export function appendAudit(
  entry: Omit<AuditEntry, "id"> & { id?: string },
): AuditEntry {
  const data = readStore();
  const created: AuditEntry = {
    id: entry.id ?? `AUD-${Date.now()}-${auditCounter++}`,
    at: entry.at,
    caseId: entry.caseId,
    event: entry.event,
    detail: entry.detail,
  };
  data.audit.push(created);
  writeStore(data);
  return created;
}

export function listAudit(): AuditEntry[] {
  const data = readStore();
  return [...data.audit]
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const cmp = b.item.at.localeCompare(a.item.at);
      return cmp !== 0 ? cmp : b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

export function stats(): StoreStats {
  const data = readStore();
  const byStatus: Record<CaseStatus, number> = {
    open: 0,
    approved: 0,
    rejected: 0,
    escalated: 0,
    awaiting_info: 0,
    overridden: 0,
  };
  const byDecision: Record<Decision, number> = {
    approve: 0,
    reject: 0,
    request_info: 0,
    escalate: 0,
  };

  for (const c of data.cases) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    byDecision[c.result.decision] = (byDecision[c.result.decision] ?? 0) + 1;
  }

  return {
    total: data.cases.length,
    byStatus,
    byDecision,
  };
}

export function saveBatch(batch: BatchRecord): BatchRecord {
  const data = readStore();
  data.batches.push(batch);
  writeStore(data);
  return batch;
}

export function listBatches(): BatchRecord[] {
  const data = readStore();
  return [...data.batches]
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const cmp = b.item.createdAt.localeCompare(a.item.createdAt);
      return cmp !== 0 ? cmp : b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

export function getBatch(id: string): BatchRecord | undefined {
  const data = readStore();
  return data.batches.find((b) => b.id === id);
}

export function getCasesByIds(ids: readonly string[]): StoredCase[] {
  const data = readStore();
  const byId = new Map(data.cases.map((c) => [c.id, c]));
  const result: StoredCase[] = [];
  for (const id of ids) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
    }
  }
  return result;
}

export function getDailySummary(
  date: string = new Date().toISOString().slice(0, 10),
): DailySummary {
  const data = readStore();
  const byStatus: Record<CaseStatus, number> = {
    open: 0,
    approved: 0,
    rejected: 0,
    escalated: 0,
    awaiting_info: 0,
    overridden: 0,
  };
  const byDecision: Record<Decision, number> = {
    approve: 0,
    reject: 0,
    request_info: 0,
    escalate: 0,
  };

  const dayCases = data.cases.filter((c) => c.createdAt.slice(0, 10) === date);
  for (const c of dayCases) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    byDecision[c.result.decision] = (byDecision[c.result.decision] ?? 0) + 1;
  }

  const actionNeeded = dayCases
    .filter((c) => c.status === "awaiting_info" || c.status === "escalated")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    date,
    total: dayCases.length,
    byStatus,
    byDecision,
    actionNeeded,
  };
}
