import fs from "node:fs";
import path from "node:path";
import type {
  CaseInput,
  CaseSource,
  Decision,
  EngineResult,
} from "../shared/types";
import {
  computeTriage,
  type DecisiveFactor,
  type FactCheck,
  type SimulatedAction,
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
  source?: CaseSource;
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
  source?: CaseSource;
}

export interface StoreStats {
  total: number;
  demoCount: number;
  autoClosed: number;
  humanReview: number;
  automationRate: number;
  byStatus: Record<CaseStatus, number>;
  byDecision: Record<Decision, number>;
}

interface StoreMeta {
  demoRemoved?: boolean;
}

interface StoreData {
  cases: StoredCase[];
  audit: AuditEntry[];
  batches: BatchRecord[];
  meta?: StoreMeta;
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
    ...(parsed.meta && typeof parsed.meta === "object"
      ? { meta: parsed.meta }
      : {}),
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

export function isDemoCase(item: StoredCase): boolean {
  return item.source === "demo";
}

export function getDemoRemoved(): boolean {
  const data = readStore();
  return data.meta?.demoRemoved === true;
}

export function setDemoRemoved(removed: boolean): void {
  const data = readStore();
  writeStore({
    ...data,
    meta: {
      ...data.meta,
      demoRemoved: removed,
    },
  });
}

export function countDemoCases(): number {
  const data = readStore();
  return data.cases.filter(isDemoCase).length;
}

export function removeDemoCases(): {
  removedCases: number;
  removedAudit: number;
} {
  const data = readStore();
  const demoIds = new Set(data.cases.filter(isDemoCase).map((c) => c.id));
  const keptCases = data.cases.filter((c) => !isDemoCase(c));
  const keptAudit = data.audit.filter(
    (a) => !demoIds.has(a.caseId) && a.source !== "demo",
  );
  const removedCases = data.cases.length - keptCases.length;
  const removedAudit = data.audit.length - keptAudit.length;
  writeStore({
    ...data,
    cases: keptCases,
    audit: keptAudit,
  });
  return { removedCases, removedAudit };
}

export function deleteCase(id: string): boolean {
  const data = readStore();
  const index = data.cases.findIndex((c) => c.id === id);
  if (index === -1) {
    return false;
  }
  const removed = data.cases[index];
  const keptCases = data.cases.filter((c) => c.id !== id);
  const keptAudit = data.audit.filter((a) => a.caseId !== id);
  const updatedBatches = data.batches.map((b) =>
    b.caseIds.includes(id)
      ? { ...b, caseIds: b.caseIds.filter((cid) => cid !== id) }
      : b,
  );
  const now = new Date().toISOString();
  keptAudit.push({
    id: `AUD-${Date.now()}-${auditCounter++}`,
    at: now,
    caseId: id,
    event: "case_deleted",
    source: removed.source === "demo" ? "demo" : "live",
    detail: `Deleted case ${id}.`,
  });
  writeStore({
    ...data,
    cases: keptCases,
    audit: keptAudit,
    batches: updatedBatches,
  });
  return true;
}

export function deleteBatch(id: string): {
  deleted: boolean;
  removedCases: number;
} {
  const data = readStore();
  const batch = data.batches.find((b) => b.id === id);
  if (!batch) {
    return { deleted: false, removedCases: 0 };
  }
  const caseIdSet = new Set(batch.caseIds);
  const keptCases = data.cases.filter(
    (c) => !caseIdSet.has(c.id) && c.batchId !== id,
  );
  const removedCases = data.cases.length - keptCases.length;
  const keptBatches = data.batches.filter((b) => b.id !== id);
  const keptAudit = data.audit.filter(
    (a) => a.caseId !== id && !caseIdSet.has(a.caseId),
  );
  keptAudit.push({
    id: `AUD-${Date.now()}-${auditCounter++}`,
    at: new Date().toISOString(),
    caseId: id,
    event: "batch_deleted",
    source: "live",
    detail: `Deleted batch ${id} (${batch.fileName}) and ${removedCases} associated case(s).`,
  });
  writeStore({
    ...data,
    cases: keptCases,
    batches: keptBatches,
    audit: keptAudit,
  });
  return { deleted: true, removedCases };
}

export function removeLiveCases(): {
  removedCases: number;
  removedBatches: number;
  removedAudit: number;
} {
  const data = readStore();
  const liveIds = new Set(data.cases.filter((c) => !isDemoCase(c)).map((c) => c.id));
  const keptCases = data.cases.filter(isDemoCase);
  const demoIds = new Set(keptCases.map((c) => c.id));
  const keptBatches = data.batches.filter((b) =>
    b.caseIds.some((id) => demoIds.has(id)),
  );
  const keptAudit = data.audit.filter(
    (a) => !liveIds.has(a.caseId) && (demoIds.has(a.caseId) || a.source === "demo"),
  );
  const removedCases = data.cases.length - keptCases.length;
  const removedBatches = data.batches.length - keptBatches.length;
  const removedAudit = data.audit.length - keptAudit.length;
  writeStore({
    ...data,
    cases: keptCases,
    batches: keptBatches,
    audit: keptAudit,
  });
  return { removedCases, removedBatches, removedAudit };
}

export function listCases(
  statusFilter?: CaseStatus,
  includeDemo = false,
): StoredCase[] {
  const data = readStore();
  const bySource = includeDemo
    ? data.cases
    : data.cases.filter((c) => !isDemoCase(c));
  const filtered = statusFilter
    ? bySource.filter((c) => c.status === statusFilter)
    : bySource;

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
  // Deduplicate per-case re-evaluations / overrides in place (same caseId + event = refresh same entry).
  if (entry.event === "case_created" || entry.event === "case_overridden") {
    const existingIdx = data.audit.findIndex(
      (a) =>
        a.caseId === entry.caseId &&
        a.event === entry.event &&
        (a.source ?? "live") === (entry.source ?? "live"),
    );
    if (existingIdx >= 0) {
      const updated: AuditEntry = {
        ...data.audit[existingIdx],
        at: entry.at,
        detail: entry.detail,
        ...(entry.source ? { source: entry.source } : {}),
      };
      data.audit[existingIdx] = updated;
      writeStore(data);
      return updated;
    }
  }
  const created: AuditEntry = {
    id: entry.id ?? `AUD-${Date.now()}-${auditCounter++}`,
    at: entry.at,
    caseId: entry.caseId,
    event: entry.event,
    detail: entry.detail,
    ...(entry.source ? { source: entry.source } : {}),
  };
  data.audit.push(created);
  writeStore(data);
  return created;
}

export function listAudit(includeDemo = false): AuditEntry[] {
  const data = readStore();
  const demoIds = new Set(data.cases.filter(isDemoCase).map((c) => c.id));
  const filtered = includeDemo
    ? data.audit
    : data.audit.filter((a) => !demoIds.has(a.caseId) && a.source !== "demo");

  return [...filtered]
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const cmp = b.item.at.localeCompare(a.item.at);
      return cmp !== 0 ? cmp : b.idx - a.idx;
    })
    .map((entry) => entry.item);
}

export function stats(includeDemo = false): StoreStats {
  const data = readStore();
  const demoCount = data.cases.filter(isDemoCase).length;
  const scoped = includeDemo
    ? data.cases
    : data.cases.filter((c) => !isDemoCase(c));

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

  let autoClosed = 0;
  let humanReview = 0;

  for (const c of scoped) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    byDecision[c.result.decision] = (byDecision[c.result.decision] ?? 0) + 1;
    const lane = computeTriage(c.input, c.result).lane;
    if (lane === "auto_closed") {
      autoClosed += 1;
    } else {
      humanReview += 1;
    }
  }

  const automationRate =
    scoped.length > 0 ? Math.round((autoClosed / scoped.length) * 100) : 0;

  return {
    total: scoped.length,
    demoCount,
    autoClosed,
    humanReview,
    automationRate,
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

export function listBatches(includeDemo = false): BatchRecord[] {
  const data = readStore();
  const demoIds = new Set(data.cases.filter(isDemoCase).map((c) => c.id));
  const filtered = includeDemo
    ? data.batches
    : data.batches.filter(
        (b) =>
          b.caseIds.length === 0 || b.caseIds.some((id) => !demoIds.has(id)),
      );

  return [...filtered]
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
  includeDemo = false,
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

  const dayCases = data.cases.filter(
    (c) =>
      c.createdAt.slice(0, 10) === date && (includeDemo || !isDemoCase(c)),
  );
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
