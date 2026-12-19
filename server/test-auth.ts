import type { Express } from "express";
import request from "supertest";
import { clearAllSessions, hashPassword } from "./auth";

const TEST_USER = "test-reviewer";
const TEST_PASS = "test-pass-12345";
const TEST_HASH = hashPassword(TEST_PASS);
const TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef";

export function configureTestAuthEnv(): void {
  process.env.REVIEWER_USERNAME = TEST_USER;
  process.env.REVIEWER_PASSWORD_HASH = TEST_HASH;
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.NODE_ENV = "test";
  clearAllSessions();
}

export async function loginAgent(app: Express) {
  configureTestAuthEnv();
  const agent = request.agent(app);
  const res = await agent.post("/api/login").send({
    username: TEST_USER,
    password: TEST_PASS,
  });
  if (res.status !== 200) {
    throw new Error(`Test login failed with status ${res.status}`);
  }
  return agent;
}
