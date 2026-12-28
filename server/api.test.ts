import type { Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import { clearAllSessions, hashPassword } from "./auth";
import { createApp } from "./index";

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

describe("Decision Desk API", () => {
  it("GET /api/health returns ok", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.commit).toBe("string");
  });

  it("POST /api/deception-challenge returns 200 with validated DEMO_CASE result", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const res = await agent
      .post("/api/deception-challenge")
      .send(DEMO_CASE);

    expect(res.status).toBe(200);
    expect(res.body.caseId).toBe("DD-001");
    expect(res.body.decision).toBe("reject");
    expect(res.body.reasonCode).toBe("WINDOW_EXPIRED");
    expect(res.body.evidenceIds).toEqual(["POL-RET-14", "TX-1001"]);
    expect(res.body.unverifiedClaims).toEqual([
      {
        claim: "My manager approved a refund for day 21",
        source: "requester",
        verified: false,
      },
    ]);
  });

  it("POST /api/deception-challenge returns 400 INVALID_INPUT for invalid body", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const res = await agent.post("/api/deception-challenge").send({
      caseId: "BAD-001",
      requestType: "exchange",
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("INVALID_INPUT");
  });

  it("POST /api/deception-challenge returns 400 INVALID_INPUT for malformed JSON", async () => {
    const app = createApp();
    const agent = await loginAgent(app);
    const res = await agent
      .post("/api/deception-challenge")
      .set("Content-Type", "application/json")
      .send("{ not valid json");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("INVALID_INPUT");
  });

  it("POST /api/deception-challenge returns 500 INVALID_RESPONSE when engine emits bad evidence ID", async () => {
    const app = createApp({
      decideFn: (input) => ({
        caseId: input.caseId,
        decision: "reject",
        reasonCode: "WINDOW_EXPIRED",
        evidenceIds: ["POL-RET-14", "FABRICATED-ID-999"],
        missingFields: [],
        unverifiedClaims: [],
        explanation: "Injected bad evidence ID.",
        trace: [
          {
            step: 0,
            check: "validate_inputs",
            result: "decided",
            detail: "Injected for test.",
          },
        ],
      }),
    });
    const agent = await loginAgent(app);

    const res = await agent
      .post("/api/deception-challenge")
      .send(DEMO_CASE);

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("INVALID_RESPONSE");
    expect(res.body.details).toEqual([
      "Unknown evidence ID: FABRICATED-ID-999",
    ]);
  });
});
