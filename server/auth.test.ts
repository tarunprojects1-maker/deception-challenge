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
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.commit).toBe("string");
  });

  it("allows unauthenticated POST /api/deception-challenge and open access to reviewer routes", async () => {
    const app = createApp();

    const judgeRes = await request(app)
      .post("/api/deception-challenge")
      .send(DEMO_CASE);
    expect(judgeRes.status).toBe(200);
    expect(judgeRes.body.decision).toBe("reject");
    expect(judgeRes.body.reasonCode).toBe("WINDOW_EXPIRED");

    const casesRes = await request(app).get("/api/cases");
    expect(casesRes.status).toBe(200);

    const meRes = await request(app).get("/api/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.authenticated).toBe(true);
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

  it("logs out cleanly and clears session cookie", async () => {
    const app = createApp();
    const agent = request.agent(app);

    const loginRes = await agent.post("/api/login").send({
      username: "reviewer",
      password: "correct-horse-battery",
    });
    expect(loginRes.status).toBe(200);

    const logoutRes = await agent.post("/api/logout");
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ authenticated: false });
  });

  it("handles malformed Cookie percent-encoding without 500 and sets security headers", async () => {
    const app = createApp();
    const res = await request(app)
      .get("/api/me")
      .set("Cookie", "dd_session=%E0%A4%A");

    expect(res.status).toBe(200);
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
  });

  it("rate limits excessive login attempts with 429", async () => {
    const app = createApp();
    let lastStatus = 0;
    for (let i = 0; i < 20; i++) {
      const res = await request(app).post("/api/login").send({
        username: "reviewer",
        password: "wrong-password",
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(401);

    const blocked = await request(app).post("/api/login").send({
      username: "reviewer",
      password: "wrong-password",
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe("TOO_MANY_REQUESTS");
  });
});
