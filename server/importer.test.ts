import type { Express } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearAllSessions, hashPassword } from "./auth";
import {
  clearLibrary,
  getLibrary,
  parseCsv,
  setLibraryPath,
} from "./importer";
import { createApp } from "./index";
import { setStorePath } from "./store";

const TEST_USER = "test-reviewer";
const TEST_PASS = "test-pass-12345";
const TEST_HASH = hashPassword(TEST_PASS);
const TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef";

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

const SAMPLES_DIR = path.resolve(process.cwd(), "samples");

describe("CSV importer and data library", () => {
  let tmpDir: string;
  let libraryFile: string;
  let storeFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-import-"));
    libraryFile = path.join(tmpDir, "library.json");
    storeFile = path.join(tmpDir, "store.json");
    setLibraryPath(libraryFile);
    setStorePath(storeFile);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("parses sample CSV files cleanly with 5 policies, 20 transactions, and 6 register entries", () => {
    const policiesCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "policies.csv"),
      "utf8",
    );
    const transactionsCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "transactions.csv"),
      "utf8",
    );
    const registerCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "register.csv"),
      "utf8",
    );

    const pRes = parseCsv("policies", policiesCsv);
    const tRes = parseCsv("transactions", transactionsCsv);
    const rRes = parseCsv("register", registerCsv);

    expect(pRes.errors).toEqual([]);
    expect(tRes.errors).toEqual([]);
    expect(rRes.errors).toEqual([]);

    expect(pRes.rows).toHaveLength(5);
    expect(tRes.rows).toHaveLength(20);
    expect(rRes.rows).toHaveLength(6);

    expect(pRes.rows.some((p) => p.status === "draft")).toBe(true);
    const tx1004Entries = rRes.rows.filter(
      (r) => r.transactionId === "TX-1004",
    );
    expect(tx1004Entries).toHaveLength(2);
    expect(new Set(tx1004Entries.map((r) => r.extensionDays)).size).toBe(2);
  });

  it("rejects missing, empty, or wrong headers", () => {
    expect(parseCsv("policies", "").errors[0].line).toBe(1);
    const wrong = parseCsv(
      "transactions",
      "id,date,price\nTX-1,2026-11-01,100\n",
    );
    expect(wrong.rows).toEqual([]);
    expect(wrong.errors).toHaveLength(1);
    expect(wrong.errors[0].line).toBe(1);
    expect(wrong.errors[0].message).toMatch(/Invalid header/i);
  });

  it("reports invalid rows with line numbers and flags duplicate IDs", () => {
    const policiesText = [
      "id,windowDays,status,authority",
      "POL-1,14,active,official",
      "POL-2,-5,active,official",
      "POL-1,30,draft,draft",
      "POL-3,notanumber,active,official",
    ].join("\n");

    const parsed = parseCsv("policies", policiesText);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.errors).toHaveLength(3);
    expect(parsed.errors.map((e) => e.line)).toEqual([3, 4, 5]);
    expect(parsed.errors[1].message).toMatch(/Duplicate ID/i);
  });

  it("rejects invalid calendar dates in transactions CSV", () => {
    const text = [
      "id,purchaseDate,amount",
      "TX-OK,2026-11-01,100",
      "TX-BAD,2026-13-45,100",
      "TX-LEAP,2026-02-29,100",
    ].join("\n");

    const parsed = parseCsv("transactions", text);
    expect(parsed.rows.map((r) => r.id)).toEqual(["TX-OK"]);
    expect(parsed.errors.map((e) => e.line)).toEqual([3, 4]);
    expect(parsed.errors[0].message).toMatch(/Invalid calendar date/i);
  });

  it("POST /api/import refuses to save when any file has errors and supports valid imports", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const policiesCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "policies.csv"),
      "utf8",
    );
    const transactionsCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "transactions.csv"),
      "utf8",
    );
    const registerCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "register.csv"),
      "utf8",
    );

    const badImport = await agent.post("/api/import").send({
      policies: policiesCsv,
      register: "id,transactionId,extensionDays,status\nREG-BAD,TX-1,-1,verified\n",
    });

    expect(badImport.status).toBe(400);
    expect(badImport.body.error).toBe("IMPORT_VALIDATION_FAILED");
    expect(badImport.body.errors[0].line).toBe(2);
    expect(getLibrary().policies).toEqual([]);

    const goodImport = await agent.post("/api/import").send({
      policies: policiesCsv,
      transactions: transactionsCsv,
      register: registerCsv,
    });

    expect(goodImport.status).toBe(200);
    expect(goodImport.body.counts).toEqual({
      policies: 5,
      transactions: 20,
      register: 6,
    });
    expect(fs.readdirSync(tmpDir)).not.toContainEqual(
      expect.stringMatching(/\.tmp$/),
    );

    const libRes = await agent.get("/api/library");
    expect(libRes.status).toBe(200);
    expect(libRes.body.counts).toEqual({
      policies: 5,
      transactions: 20,
      register: 6,
    });

    clearLibrary();
    expect(getLibrary().policies).toEqual([]);
  });

  it("POST /api/cases/from-library decides from library and returns MISSING_DETAIL for unknown tx", async () => {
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

    // TX-1001 on day 21 with REG-7 -> approve
    const approveRes = await agent
      .post("/api/cases/from-library")
      .send({
        caseId: "LIB-001",
        requestDate: "2026-11-22",
        transactionId: "TX-1001",
        customerMessage: "My manager approved a refund for day 21.",
        registerStatus: "available",
      });
    expect(approveRes.status).toBe(201);
    expect(approveRes.body.result.decision).toBe("approve");
    expect(approveRes.body.result.reasonCode).toBe("EXCEPTION_VERIFIED");
    expect(approveRes.body.result.evidenceIds).toEqual([
      "POL-RET-14",
      "TX-1001",
      "REG-7",
    ]);

    // TX-1004 with conflicting register entries -> escalate
    const escalateRes = await agent
      .post("/api/cases/from-library")
      .send({
        caseId: "LIB-002",
        requestDate: "2026-11-22",
        transactionId: "TX-1004",
        customerMessage: "Please process my refund.",
        registerStatus: "available",
      });
    expect(escalateRes.status).toBe(201);
    expect(escalateRes.body.result.decision).toBe("escalate");
    expect(escalateRes.body.result.reasonCode).toBe("RECORD_CONFLICT");

    // TX-9999 missing from library -> request_info / MISSING_DETAIL
    const missingRes = await agent
      .post("/api/cases/from-library")
      .send({
        caseId: "LIB-003",
        requestDate: "2026-11-22",
        transactionId: "TX-9999",
        customerMessage: "My manager approved this refund.",
        registerStatus: "available",
      });
    expect(missingRes.status).toBe(201);
    expect(missingRes.body.result.decision).toBe("request_info");
    expect(missingRes.body.result.reasonCode).toBe("MISSING_DETAIL");

    // Saved to store + audited
    const casesRes = await agent.get("/api/cases");
    expect(casesRes.body).toHaveLength(3);
    const auditRes = await agent.get("/api/audit");
    expect(auditRes.body).toHaveLength(3);
  });

  it("auto-reevaluates waiting live cases when library CSVs are uploaded or deleted", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    // 1. Upload requests BEFORE any policies/transactions/register exist
    const requestsCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "requests.csv"),
      "utf8",
    );
    const batchRes = await agent.post("/api/batches").send({
      fileName: "requests.csv",
      csv: requestsCsv,
    });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.batch.validCount).toBe(28);
    expect(
      batchRes.body.results.every(
        (c: { result: { decision: string; reasonCode: string } }) =>
          c.result.decision === "request_info" &&
          c.result.reasonCode === "MISSING_DETAIL",
      ),
    ).toBe(true);

    // 2. Upload policies, transactions, and register -> waiting cases auto-decide
    const policiesCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "policies.csv"),
      "utf8",
    );
    const transactionsCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "transactions.csv"),
      "utf8",
    );
    const registerCsv = fs.readFileSync(
      path.join(SAMPLES_DIR, "register.csv"),
      "utf8",
    );
    const impRes = await agent.post("/api/import").send({
      policies: policiesCsv,
      transactions: transactionsCsv,
      register: registerCsv,
    });
    expect(impRes.status).toBe(200);
    expect(impRes.body.reevaluated.updated).toBeGreaterThan(0);

    const statsAfterImport = await agent.get("/api/stats");
    expect(statsAfterImport.body.byDecision.approve).toBeGreaterThan(0);
    expect(statsAfterImport.body.byDecision.reject).toBeGreaterThan(0);
    expect(statsAfterImport.body.byDecision.escalate).toBeGreaterThan(0);
    expect(statsAfterImport.body.byDecision.request_info).toBeGreaterThan(0);

    // 3. Delete policies -> all live cases immediately revert to request_info / MISSING_DETAIL
    const delRes = await agent.delete("/api/library?kind=policies");
    expect(delRes.status).toBe(200);
    expect(delRes.body.reevaluated.updated).toBeGreaterThan(0);

    const statsNoPolicy = await agent.get("/api/stats");
    expect(statsNoPolicy.body.byDecision.approve).toBe(0);
    expect(statsNoPolicy.body.byDecision.reject).toBe(0);
    expect(statsNoPolicy.body.byDecision.escalate).toBe(0);
    expect(statsNoPolicy.body.byDecision.request_info).toBe(28);

    // 4. Re-upload policies -> decisions immediately return
    const reimpRes = await agent.post("/api/import").send({ policies: policiesCsv });
    expect(reimpRes.status).toBe(200);
    const statsFinal = await agent.get("/api/stats");
    expect(statsFinal.body.byDecision).toEqual(statsAfterImport.body.byDecision);
  });
});
