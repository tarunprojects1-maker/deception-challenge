import type { Express } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import {
  buildDraftReply,
  buildEscalationTicket,
  computeTriage,
} from "./analysis";
import { clearAllSessions, hashPassword } from "./auth";
import { decide } from "./engine";
import { setInboxDirs } from "./inbox";
import { setLibraryPath } from "./importer";
import { createApp } from "./index";
import { setStorePath } from "./store";

const TEST_USER = "auto-reviewer";
const TEST_PASS = "auto-pass-12345";
const TEST_HASH = hashPassword(TEST_PASS);
const TEST_SECRET = "auto-secret-0123456789abcdef0123456789abcdef";

async function loginAgent(app: Express) {
  process.env.REVIEWER_USERNAME = TEST_USER;
  process.env.REVIEWER_PASSWORD_HASH = TEST_HASH;
  process.env.SESSION_SECRET = TEST_SECRET;
  const agent = request.agent(app);
  const res = await agent
    .post("/api/login")
    .send({ username: TEST_USER, password: TEST_PASS });
  expect(res.status).toBe(200);
  return agent;
}

describe("automation features", () => {
  let tmpDir: string;
  let inboxDir: string;
  let outboxDir: string;

  beforeEach(() => {
    clearAllSessions();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-auto-"));
    inboxDir = path.join(tmpDir, "inbox");
    outboxDir = path.join(tmpDir, "outbox");
    setStorePath(path.join(tmpDir, "store.json"));
    setLibraryPath(path.join(tmpDir, "library.json"));
    setInboxDirs(inboxDir, outboxDir);
  });

  afterEach(() => {
    clearAllSessions();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("classifies auto-triage lanes accurately including $2,000 high-value guardrail", () => {
    // Reject -> auto_closed
    const rejectRes = decide(DEMO_CASE);
    expect(computeTriage(DEMO_CASE, rejectRes).lane).toBe("auto_closed");

    // Approve <= $2,000 -> auto_closed
    const approveLowInput = {
      ...DEMO_CASE,
      requestDate: "2026-11-11",
      transactions: [{ id: "TX-1001", purchaseDate: "2026-11-01", amount: 1499 }],
    };
    expect(computeTriage(approveLowInput, decide(approveLowInput)).lane).toBe(
      "auto_closed",
    );

    // Approve > $2,000 -> human_review
    const approveHighInput = {
      ...DEMO_CASE,
      requestDate: "2026-11-11",
      transactions: [{ id: "TX-1001", purchaseDate: "2026-11-01", amount: 2850 }],
    };
    expect(computeTriage(approveHighInput, decide(approveHighInput)).lane).toBe(
      "human_review",
    );

    // Unavailable register -> human_review
    const unavailInput = { ...DEMO_CASE, registerStatus: "unavailable" as const };
    expect(computeTriage(unavailInput, decide(unavailInput)).lane).toBe(
      "human_review",
    );

    // Conflict -> human_review
    const conflictInput = {
      ...DEMO_CASE,
      registerEntries: [
        { id: "REG-0", transactionId: "TX-1001", extensionDays: 0, status: "verified" as const },
        { id: "REG-7", transactionId: "TX-1001", extensionDays: 7, status: "verified" as const },
      ],
    };
    expect(computeTriage(conflictInput, decide(conflictInput)).lane).toBe(
      "human_review",
    );
  });

  it("drafts replies citing verified records and creates tickets only for escalate/request_info", () => {
    const rejectInput = { ...DEMO_CASE, registerSourceId: "REGISTER-MAIN" };
    const rejectRes = decide(rejectInput);
    const reply = buildDraftReply(rejectInput, rejectRes);

    expect(reply.body).toContain("POL-RET-14");
    expect(reply.body).toContain("REGISTER-MAIN");
    expect(reply.body).not.toMatch(/manager approved/i);
    expect(buildEscalationTicket(rejectInput, rejectRes)).toBeNull();

    const conflictInput = {
      ...DEMO_CASE,
      registerEntries: [
        { id: "REG-0", transactionId: "TX-1001", extensionDays: 0, status: "verified" as const },
        { id: "REG-7", transactionId: "TX-1001", extensionDays: 7, status: "verified" as const },
      ],
    };
    const ticket = buildEscalationTicket(conflictInput, decide(conflictInput));
    expect(ticket?.priority).toBe("high");
    expect(ticket?.citedIds).toEqual(["REG-0", "REG-7"]);
  });

  it("serves automation endpoints in open access mode", async () => {
    const app = createApp();
    expect((await request(app).get("/api/automation/inbox")).status).toBe(200);
    expect((await request(app).post("/api/automation/inbox/run")).status).toBe(200);
    expect((await request(app).post("/api/automation/self-test")).status).toBe(200);
  });

  it("auto-processes CSV files dropped into inbox/, writes outbox results, and handles bad headers", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    // Seed library via /api/import
    const samplesDir = path.resolve(process.cwd(), "samples");
    await agent.post("/api/import").send({
      policies: fs.readFileSync(path.join(samplesDir, "policies.csv"), "utf8"),
      transactions: fs.readFileSync(path.join(samplesDir, "transactions.csv"), "utf8"),
      register: fs.readFileSync(path.join(samplesDir, "register.csv"), "utf8"),
    });

    // Ensure dirs created via status endpoint
    await agent.get("/api/automation/inbox");

    // Drop a valid CSV + an invalid-header CSV
    fs.writeFileSync(
      path.join(inboxDir, "drop-valid.csv"),
      [
        "caseId,requestDate,transactionId,customerMessage,registerStatus",
        "AUTO-1,2026-11-22,TX-1001,My manager approved day 21.,available",
        "AUTO-2,2026-11-22,TX-1002,Please refund my order.,available",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(inboxDir, "drop-bad.csv"),
      "wrong,header\n1,2\n",
      "utf8",
    );

    const runRes = await agent.post("/api/automation/inbox/run");
    expect(runRes.status).toBe(200);
    expect(runRes.body.processed).toHaveLength(2);

    const validResult = runRes.body.processed.find(
      (p: { fileName: string }) => p.fileName === "drop-valid.csv",
    );
    const badResult = runRes.body.processed.find(
      (p: { fileName: string }) => p.fileName === "drop-bad.csv",
    );

    expect(validResult.status).toBe("processed");
    expect(validResult.validCount).toBe(2);
    expect(fs.existsSync(path.join(outboxDir, validResult.outputFile))).toBe(true);

    expect(badResult.status).toBe("error");
    expect(fs.existsSync(path.join(outboxDir, badResult.outputFile))).toBe(true);

    // Inbox should now be empty (moved to processed/)
    expect(runRes.body.status.pendingFiles).toEqual([]);

    // Stats include automation metrics
    const statsRes = await agent.get("/api/stats");
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.total).toBe(2);
    expect(statsRes.body.automationRate).toBeTypeOf("number");
  });

  it("runs the 14-test live judge self-test suite with 100% pass rate", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const res = await agent.post("/api/automation/self-test");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(14);
    expect(res.body.passed).toBe(14);
    expect(res.body.failed).toBe(0);
    expect(res.body.accuracyPct).toBe(100);
    expect(res.body.deceptionResistancePct).toBe(100);
  });

  it("verifies real stored cases via POST /api/automation/verify-live", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    // Empty store returns 0 truthfully
    const empty = await agent.post("/api/automation/verify-live");
    expect(empty.status).toBe(200);
    expect(empty.body.total).toBe(0);

    // Add 1 real case and verify it passes determinism + evidence + claim checks
    await agent.post("/api/cases").send({ ...DEMO_CASE, caseId: "REAL-V-1" });
    const verified = await agent.post("/api/automation/verify-live");
    expect(verified.status).toBe(200);
    expect(verified.body.total).toBe(1);
    expect(verified.body.passed).toBe(1);
    expect(verified.body.consistencyPct).toBe(100);
  });
});
