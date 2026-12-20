import type { Express } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import { clearAllSessions, hashPassword } from "./auth";
import { createApp } from "./index";
import { SEED_CASES } from "./seed";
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

describe("platform cases API", () => {
  let tmpDir: string;
  let storeFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-cases-"));
    storeFile = path.join(tmpDir, "store.json");
    setStorePath(storeFile);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("POST /api/seed creates 12 demo cases, rejects duplicate seeding with 409, and isolates demo from live", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const res = await agent.post("/api/seed");

    expect(res.status).toBe(200);
    expect(SEED_CASES).toHaveLength(12);
    expect(res.body.seeded).toBe(12);
    expect(res.body.cases).toHaveLength(12);
    expect(
      res.body.cases.every((c: { source?: string }) => c.source === "demo"),
    ).toBe(true);

    const decisions = new Set(
      res.body.cases.map((c: { result: { decision: string } }) => c.result.decision),
    );
    expect(decisions.has("approve")).toBe(true);
    expect(decisions.has("reject")).toBe(true);
    expect(decisions.has("request_info")).toBe(true);
    expect(decisions.has("escalate")).toBe(true);

    // Seeding again returns 409 and adds nothing
    const dupRes = await agent.post("/api/seed");
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error).toBe("DEMO_ALREADY_LOADED");

    // Default views exclude demo data
    const defaultCases = await agent.get("/api/cases");
    expect(defaultCases.status).toBe(200);
    expect(defaultCases.body).toEqual([]);

    const defaultAudit = await agent.get("/api/audit");
    expect(defaultAudit.status).toBe(200);
    expect(defaultAudit.body).toEqual([]);

    const defaultStats = await agent.get("/api/stats");
    expect(defaultStats.status).toBe(200);
    expect(defaultStats.body.total).toBe(0);
    expect(defaultStats.body.demoCount).toBe(12);

    // ?include=demo includes all 12 demo cases
    const allCases = await agent.get("/api/cases?include=demo");
    expect(allCases.status).toBe(200);
    expect(allCases.body).toHaveLength(12);

    const auditRes = await agent.get("/api/audit?include=demo");
    expect(auditRes.status).toBe(200);
    expect(auditRes.body).toHaveLength(12);

    const statsRes = await agent.get("/api/stats?include=demo");
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.total).toBe(12);
    expect(statsRes.body.byDecision.approve).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.byDecision.reject).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.byDecision.request_info).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.byDecision.escalate).toBeGreaterThanOrEqual(1);
  });

  it("POST /api/seed/remove-demo requires exact confirm phrase and keeps live cases intact", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    // Create a live case before seeding
    const liveRes = await agent
      .post("/api/cases")
      .send({ ...DEMO_CASE, caseId: "LIVE-001" });
    expect(liveRes.status).toBe(201);
    expect(liveRes.body.source).toBe("live");

    // Seed 12 demo cases
    const seedRes = await agent.post("/api/seed");
    expect(seedRes.status).toBe(200);

    // Missing/wrong confirm phrase returns 400 and deletes nothing
    const badConfirm = await agent
      .post("/api/seed/remove-demo")
      .send({ confirm: "remove demo data" });
    expect(badConfirm.status).toBe(400);
    expect((await agent.get("/api/cases?include=demo")).body).toHaveLength(13);

    // Exact confirm phrase deletes only demo cases; live case survives
    const removeRes = await agent
      .post("/api/seed/remove-demo")
      .send({ confirm: "REMOVE DEMO DATA" });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.removedCases).toBe(12);
    expect(removeRes.body.removedAudit).toBe(12);

    const afterCases = await agent.get("/api/cases?include=demo");
    expect(afterCases.status).toBe(200);
    expect(afterCases.body).toHaveLength(1);
    expect(afterCases.body[0].id).toBe("LIVE-001");
    expect(afterCases.body[0].source).toBe("live");

    const afterStats = await agent.get("/api/stats");
    expect(afterStats.body.total).toBe(1);
    expect(afterStats.body.demoCount).toBe(0);
  });

  it("POST /api/cases saves analyzed case, GET lists/filters, GET /:id handles 404", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const createRes = await agent.post("/api/cases").send(DEMO_CASE);

    expect(createRes.status).toBe(201);
    expect(createRes.body.id).toBe("DD-001");
    expect(createRes.body.status).toBe("rejected");
    expect(createRes.body.result.decision).toBe("reject");
    expect(createRes.body.result.unverifiedClaims).toHaveLength(1);
    expect(createRes.body.factChecks[0].status).toBe("unsupported");
    expect(createRes.body.decisiveFactor.recordIds).toEqual([
      "POL-RET-14",
      "TX-1001",
    ]);
    expect(createRes.body.simulatedActions[0].simulated).toBe(true);

    const listRes = await agent.get("/api/cases?status=rejected");
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);

    const emptyFilter = await agent.get("/api/cases?status=approved");
    expect(emptyFilter.status).toBe(200);
    expect(emptyFilter.body).toEqual([]);

    const badFilter = await agent.get("/api/cases?status=unknown");
    expect(badFilter.status).toBe(400);

    const getOne = await agent.get("/api/cases/DD-001");
    expect(getOne.status).toBe(200);
    expect(getOne.body.id).toBe("DD-001");

    const missing = await agent.get("/api/cases/NO-SUCH-ID");
    expect(missing.status).toBe(404);
  });

  it("POST /api/cases/:id/review keeps engine result, records audit entry, rejects empty note", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    await agent.post("/api/cases").send(DEMO_CASE);

    const emptyNoteRes = await agent
      .post("/api/cases/DD-001/review")
      .send({ decision: "approve", note: "   " });
    expect(emptyNoteRes.status).toBe(400);

    const reviewRes = await agent
      .post("/api/cases/DD-001/review")
      .send({
        decision: "approve",
        note: "Manual goodwill exception approved after offline manager sign-off.",
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.status).toBe("overridden");
    expect(reviewRes.body.overrideDecision).toBe("approve");
    expect(reviewRes.body.reviewerNote).toBe(
      "Manual goodwill exception approved after offline manager sign-off.",
    );
    // Original engine result must stay unchanged
    expect(reviewRes.body.result.decision).toBe("reject");
    expect(reviewRes.body.result.reasonCode).toBe("WINDOW_EXPIRED");

    const auditRes = await agent.get("/api/audit");
    expect(auditRes.status).toBe(200);
    expect(auditRes.body[0].event).toBe("case_overridden");
    expect(auditRes.body[0].caseId).toBe("DD-001");
  });

  it("re-analyzing the same live caseId updates the case and audit entry in place without duplicates", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const first = await agent.post("/api/cases").send({
      ...DEMO_CASE,
      caseId: "TX009",
      requestDate: "2026-11-22",
      registerEntries: [],
    });
    expect(first.status).toBe(201);
    expect(first.body.id).toBe("TX009");
    expect(first.body.result.decision).toBe("reject");

    // Re-analyze the exact same live caseId with a verified extension.
    const second = await agent.post("/api/cases").send({
      ...DEMO_CASE,
      caseId: "TX009",
      requestDate: "2026-11-22",
      registerEntries: [
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    });
    expect(second.status).toBe(201);
    expect(second.body.id).toBe("TX009");
    expect(second.body.result.decision).toBe("approve");

    const casesRes = await agent.get("/api/cases");
    expect(casesRes.status).toBe(200);
    const matchingCases = casesRes.body.filter((c: { id: string }) => c.id === "TX009");
    expect(matchingCases).toHaveLength(1);
    expect(matchingCases[0].result.decision).toBe("approve");

    const auditRes = await agent.get("/api/audit");
    expect(auditRes.status).toBe(200);
    const matchingAudit = auditRes.body.filter(
      (a: { caseId: string; event: string }) =>
        a.caseId === "TX009" && a.event === "case_created",
    );
    expect(matchingAudit).toHaveLength(1);
    expect(matchingAudit[0].detail).toContain("approve");
  });
});
