import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import {
  buildDecisiveFactor,
  buildFactChecks,
  buildSimulatedActions,
} from "./analysis";
import { decide } from "./engine";
import {
  appendAudit,
  countDemoCases,
  getCase,
  getDemoRemoved,
  listAudit,
  listCases,
  removeDemoCases,
  saveCase,
  setDemoRemoved,
  setStorePath,
  stats,
  updateCase,
  type StoredCase,
} from "./store";

function makeStoredCase(id: string, createdAt: string): StoredCase {
  const input = { ...DEMO_CASE, caseId: id };
  const result = decide(input);
  return {
    id,
    input,
    result,
    factChecks: buildFactChecks(input, result),
    decisiveFactor: buildDecisiveFactor(input, result),
    simulatedActions: buildSimulatedActions(result, createdAt),
    status: "rejected",
    reviewerNote: null,
    overrideDecision: null,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("store persistence", () => {
  let tmpDir: string;
  let storeFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-store-"));
    storeFile = path.join(tmpDir, "store.json");
    setStorePath(storeFile);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates store file automatically if missing and leaves no temp files", () => {
    expect(fs.existsSync(storeFile)).toBe(false);
    expect(listCases()).toEqual([]);
    expect(fs.existsSync(storeFile)).toBe(true);

    const files = fs.readdirSync(tmpDir);
    expect(files).toEqual(["store.json"]);
  });

  it("saves, reads, filters, orders newest first, updates, and computes stats", () => {
    saveCase(makeStoredCase("C-1", "2026-12-01T10:00:00.000Z"));
    saveCase(makeStoredCase("C-2", "2026-12-01T11:00:00.000Z"));

    const all = listCases();
    expect(all.map((c) => c.id)).toEqual(["C-2", "C-1"]);
    expect(getCase("C-1")?.id).toBe("C-1");

    const updated = updateCase("C-1", {
      status: "overridden",
      overrideDecision: "approve",
      reviewerNote: "Approved by escalation lead.",
      updatedAt: "2026-12-01T12:00:00.000Z",
    });
    expect(updated?.status).toBe("overridden");
    expect(updated?.result.decision).toBe("reject");

    expect(listCases("overridden").map((c) => c.id)).toEqual(["C-1"]);
    expect(listCases("rejected").map((c) => c.id)).toEqual(["C-2"]);

    appendAudit({
      at: "2026-12-01T10:00:00.000Z",
      caseId: "C-1",
      event: "case_created",
      detail: "Created C-1",
    });
    appendAudit({
      at: "2026-12-01T12:00:00.000Z",
      caseId: "C-1",
      event: "case_overridden",
      detail: "Overrode C-1",
    });

    expect(listAudit().map((a) => a.event)).toEqual([
      "case_overridden",
      "case_created",
    ]);

    const s = stats();
    expect(s.total).toBe(2);
    expect(s.byStatus.overridden).toBe(1);
    expect(s.byStatus.rejected).toBe(1);
    expect(s.byDecision.reject).toBe(2);
  });

  it("treats missing source as live and isolates/removes demo cases only", () => {
    // Missing source -> live
    saveCase(makeStoredCase("LIVE-MISSING-SRC", "2026-12-01T10:00:00.000Z"));
    // Explicit demo
    saveCase({
      ...makeStoredCase("DEMO-1", "2026-12-01T11:00:00.000Z"),
      source: "demo",
    });
    appendAudit({
      at: "2026-12-01T10:00:00.000Z",
      caseId: "LIVE-MISSING-SRC",
      event: "case_created",
      detail: "Live case",
    });
    appendAudit({
      at: "2026-12-01T11:00:00.000Z",
      caseId: "DEMO-1",
      event: "case_seeded",
      source: "demo",
      detail: "Demo case",
    });

    expect(countDemoCases()).toBe(1);
    expect(listCases().map((c) => c.id)).toEqual(["LIVE-MISSING-SRC"]);
    expect(listCases(undefined, true).map((c) => c.id)).toEqual([
      "DEMO-1",
      "LIVE-MISSING-SRC",
    ]);
    expect(listAudit().map((a) => a.caseId)).toEqual(["LIVE-MISSING-SRC"]);
    expect(listAudit(true)).toHaveLength(2);

    const removed = removeDemoCases();
    expect(removed).toEqual({ removedCases: 1, removedAudit: 1 });
    expect(listCases(undefined, true).map((c) => c.id)).toEqual([
      "LIVE-MISSING-SRC",
    ]);
    expect(listAudit(true).map((a) => a.caseId)).toEqual(["LIVE-MISSING-SRC"]);
  });

  it("persists demoRemoved metadata flag in store.json", () => {
    expect(getDemoRemoved()).toBe(false);
    setDemoRemoved(true);
    expect(getDemoRemoved()).toBe(true);
    setDemoRemoved(false);
    expect(getDemoRemoved()).toBe(false);
  });
});
