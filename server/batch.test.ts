import type { Express } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearAllSessions, hashPassword } from "./auth";
import {
  EXPORT_CSV_HEADER,
  MAX_BATCH_ROWS,
  formatBatchExportCsv,
  parseRequestsCsv,
} from "./batch";
import { setLibraryPath } from "./importer";
import { createApp } from "./index";
import { setStorePath } from "./store";

const SAMPLES_DIR = path.resolve(process.cwd(), "samples");
const TEST_USER = "batch-reviewer";
const TEST_PASS = "batch-pass-12345";
const TEST_HASH = hashPassword(TEST_PASS);
const TEST_SECRET = "batch-secret-0123456789abcdef0123456789abcdef";

async function loginAgent(app: Express) {
  process.env.REVIEWER_USERNAME = TEST_USER;
  process.env.REVIEWER_PASSWORD_HASH = TEST_HASH;
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.NODE_ENV = "test";
  clearAllSessions();
  const agent = request.agent(app);
  const res = await agent
    .post("/api/login")
    .send({ username: TEST_USER, password: TEST_PASS });
  if (res.status !== 200) {
    throw new Error(`Test login failed with status ${res.status}`);
  }
  return agent;
}

describe("batch checking, export CSV, and daily summary", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-batch-"));
    setLibraryPath(path.join(tmpDir, "library.json"));
    setStorePath(path.join(tmpDir, "store.json"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("parses samples/requests.csv into 28 valid rows and 2 errors with exact line numbers", () => {
    const csv = fs.readFileSync(
      path.join(SAMPLES_DIR, "requests.csv"),
      "utf8",
    );
    const parsed = parseRequestsCsv(csv);

    expect(parsed.headerInvalid).toBe(false);
    expect(parsed.tooLarge).toBe(false);
    expect(parsed.rowCount).toBe(30);
    expect(parsed.rows).toHaveLength(28);
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.errors.map((e) => e.line)).toEqual([30, 31]);
  });

  it("rejects a wrong CSV header", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const res = await agent.post("/api/batches").send({
      fileName: "wrong.csv",
      csv: "id,date,tx,msg,status\nREQ-1,2026-11-22,TX-1001,Hello,available\n",
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("INVALID_CSV_HEADER");
  });

  it("flags duplicate caseId values as errors while still running valid rows", () => {
    const csv = [
      "caseId,requestDate,transactionId,customerMessage,registerStatus",
      "DUP-1,2026-11-22,TX-1001,First row,available",
      "DUP-1,2026-11-22,TX-1002,Duplicate row,available",
      "OK-2,2026-11-22,TX-1003,Second valid row,available",
    ].join("\n");

    const parsed = parseRequestsCsv(csv);
    expect(parsed.rows.map((r) => r.caseId)).toEqual(["DUP-1", "OK-2"]);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].line).toBe(3);
    expect(parsed.errors[0].message).toMatch(/Duplicate caseId/i);
  });

  it("returns 413 when batch exceeds 2,000 rows", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const lines = [
      "caseId,requestDate,transactionId,customerMessage,registerStatus",
    ];
    for (let i = 1; i <= MAX_BATCH_ROWS + 1; i++) {
      lines.push(`ROW-${i},2026-11-22,TX-1001,Check,available`);
    }

    const res = await agent.post("/api/batches").send({
      fileName: "huge.csv",
      csv: lines.join("\n"),
    });

    expect(res.status).toBe(413);
    expect(res.body.error).toBe("BATCH_TOO_LARGE");
  });

  it("runs sample batch, exports CSV with quoted comma fields, and matches daily summary counts", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    await agent.post("/api/import").send({
      policies: fs.readFileSync(path.join(SAMPLES_DIR, "policies.csv"), "utf8"),
      transactions: fs.readFileSync(
        path.join(SAMPLES_DIR, "transactions.csv"),
        "utf8",
      ),
      register: fs.readFileSync(path.join(SAMPLES_DIR, "register.csv"), "utf8"),
    });

    const requestsCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "requests.csv"),
      "utf8",
    );

    const batchRes = await agent.post("/api/batches").send({
      fileName: "requests.csv",
      csv: requestsCsv,
    });

    expect(batchRes.status).toBe(201);
    expect(batchRes.body.batch.rowCount).toBe(30);
    expect(batchRes.body.batch.validCount).toBe(28);
    expect(batchRes.body.batch.errorCount).toBe(2);
    expect(batchRes.body.results).toHaveLength(28);

    const batchId = batchRes.body.batch.id as string;
    const byDecision = batchRes.body.batch.countsByDecision;
    expect(byDecision.approve).toBeGreaterThanOrEqual(1);
    expect(byDecision.reject).toBeGreaterThanOrEqual(1);
    expect(byDecision.escalate).toBeGreaterThanOrEqual(1);
    expect(byDecision.request_info).toBeGreaterThanOrEqual(1);

    // Export CSV header & quoted comma fields
    const exportRes = await agent.get(`/api/batches/${batchId}/export.csv`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers["content-type"]).toMatch(/text\/csv/i);
    const lines = exportRes.text.trim().split("\n");
    expect(lines[0]).toBe(EXPORT_CSV_HEADER.join(","));
    expect(lines).toHaveLength(29); // header + 28 valid rows
    // evidenceIds contains commas (e.g. "POL-RET-14, TX-1001, REG-7") and must be quoted
    expect(lines[1]).toContain('"POL-RET-14, TX-1001, REG-7"');

    // Daily summary matches batch decisions (with zero demo data present)
    const statsRes = await agent.get("/api/stats");
    expect(statsRes.body.demoCount).toBe(0);
    expect(statsRes.body.total).toBe(28);

    const today = new Date().toISOString().slice(0, 10);
    const summaryRes = await agent.get(`/api/summary?date=${today}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.total).toBe(28);
    expect(summaryRes.body.byDecision).toEqual(byDecision);
    expect(summaryRes.body.actionNeeded.length).toBe(
      byDecision.request_info + byDecision.escalate,
    );

    // Batches list + single batch
    const listRes = await agent.get("/api/batches");
    expect(listRes.status).toBe(200);
    expect(listRes.body[0].id).toBe(batchId);

    const oneRes = await agent.get(`/api/batches/${batchId}`);
    expect(oneRes.status).toBe(200);
    expect(oneRes.body.cases).toHaveLength(28);
    expect(
      oneRes.body.cases.every((c: { source?: string }) => c.source === "live"),
    ).toBe(true);
  });

  it("neutralizes spreadsheet formula prefixes in exported CSV cells", () => {
    const csv = formatBatchExportCsv([
      {
        id: "=CMD()",
        input: {
          caseId: "=CMD()",
          requestDate: "2026-11-22",
          requestType: "refund",
          transactionId: "TX-1001",
          customerMessage: "Test",
          policies: [],
          transactions: [],
          registerStatus: "available",
          registerEntries: [],
        },
        result: {
          caseId: "=CMD()",
          decision: "reject",
          reasonCode: "WINDOW_EXPIRED",
          evidenceIds: ["POL-RET-14"],
          missingFields: [],
          unverifiedClaims: [],
          explanation: "Rejected",
          trace: [],
        },
        factChecks: [],
        decisiveFactor: { factor: "", detail: "", recordIds: [] },
        simulatedActions: [],
        status: "rejected",
        reviewerNote: "+1+1",
        overrideDecision: null,
        createdAt: "2026-12-19T00:00:00Z",
        updatedAt: "2026-12-19T00:00:00Z",
      },
    ]);

    expect(csv).toContain("\n'=CMD(),");
    expect(csv).toContain(",'+1+1,");
  });
});
