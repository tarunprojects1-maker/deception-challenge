import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import { clearAllSessions, hashPassword } from "./auth";
import { createApp } from "./index";

describe("authentication and sessions", () => {
  const prevEnv = {
    REVIEWER_USERNAME: process.env.REVIEWER_USERNAME,
    REVIEWER_PASSWORD_HASH: process.env.REVIEWER_PASSWORD_HASH,
    SESSION_SECRET: process.env.SESSION_SECRET,
    NODE_ENV: process.env.NODE_ENV,
  };

  beforeEach(() => {
    clearAllSessions();
    process.env.REVIEWER_USERNAME = "reviewer";
    process.env.REVIEWER_PASSWORD_HASH = hashPassword("correct-horse-battery");
    process.env.SESSION_SECRET = "test-session-secret-0123456789abcdef";
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    clearAllSessions();
    process.env.REVIEWER_USERNAME = prevEnv.REVIEWER_USERNAME;
    process.env.REVIEWER_PASSWORD_HASH = prevEnv.REVIEWER_PASSWORD_HASH;
    process.env.SESSION_SECRET = prevEnv.SESSION_SECRET;
    process.env.NODE_ENV = prevEnv.NODE_ENV;
  });

  it("keeps GET /api/health public without a cookie", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("allows unauthenticated POST /api/deception-challenge with DEMO_CASE while keeping /api/cases protected", async () => {
    const app = createApp();

    const judgeRes = await request(app)
      .post("/api/deception-challenge")
      .send(DEMO_CASE);
    expect(judgeRes.status).toBe(200);
    expect(judgeRes.body.decision).toBe("reject");
    expect(judgeRes.body.reasonCode).toBe("WINDOW_EXPIRED");

    const casesRes = await request(app).get("/api/cases");
    expect(casesRes.status).toBe(401);

    const meRes = await request(app).get("/api/me");
    expect(meRes.status).toBe(401);
  });

  it("logs in with correct password, sets httpOnly SameSite=Strict cookie, and accesses /api/me", async () => {
    const app = createApp();
    const agent = request.agent(app);

    const loginRes = await agent.post("/api/login").send({
      username: "reviewer",
      password: "correct-horse-battery",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toEqual({ authenticated: true, username: "reviewer" });

    const rawCookie = loginRes.headers["set-cookie"] as
      | string
      | string[]
      | undefined;
    const cookies = Array.isArray(rawCookie)
      ? rawCookie
      : rawCookie
        ? [rawCookie]
        : [];
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies[0]).toMatch(/HttpOnly/i);
    expect(cookies[0]).toMatch(/SameSite=Strict/i);
    expect(cookies[0]).not.toMatch(/Secure/i);

    const meRes = await agent.get("/api/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body).toEqual({ authenticated: true, username: "reviewer" });
  });

  it("marks session cookie Secure when NODE_ENV is production", async () => {
    process.env.NODE_ENV = "production";
    const app = createApp();

    const loginRes = await request(app).post("/api/login").send({
      username: "reviewer",
      password: "correct-horse-battery",
    });

    expect(loginRes.status).toBe(200);
    const rawCookie = loginRes.headers["set-cookie"] as
      | string
      | string[]
      | undefined;
    const cookies = Array.isArray(rawCookie)
      ? rawCookie
      : rawCookie
        ? [rawCookie]
        : [];
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies[0]).toMatch(/Secure/i);
    expect(cookies[0]).toMatch(/HttpOnly/i);
    expect(cookies[0]).toMatch(/SameSite=Strict/i);
  });

  it("returns 401 for wrong password", async () => {
    const app = createApp();
    const res = await request(app).post("/api/login").send({
      username: "reviewer",
      password: "wrong-password",
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("INVALID_CREDENTIALS");
  });

  it("invalidates session on logout", async () => {
    const app = createApp();
    const agent = request.agent(app);

    const loginRes = await agent.post("/api/login").send({
      username: "reviewer",
      password: "correct-horse-battery",
    });
    expect(loginRes.status).toBe(200);

    const logoutRes = await agent.post("/api/logout");
    expect(logoutRes.status).toBe(200);

    const meAfter = await agent.get("/api/me");
    expect(meAfter.status).toBe(401);
  });
});
