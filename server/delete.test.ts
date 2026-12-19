import type { Express } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_CASE } from "../shared/types";
import { clearAllSessions, hashPassword } from "./auth";
import { setInboxDirs } from "./inbox";
import { setLibraryPath } from "./importer";
import { createApp } from "./index";
import { setStorePath } from "./store";

const TEST_USER = "del-reviewer";
const TEST_PASS = "del-pass-12345";
const TEST_HASH = hashPassword(TEST_PASS);
const TEST_SECRET = "del-secret-0123456789abcdef0123456789abcdef";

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

describe("delete endpoints for uploaded and created data", () => {
  let tmpDir: string;
  let inboxDir: string;
  let outboxDir: string;

  beforeEach(() => {
    clearAllSessions();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-del-"));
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

  it("deletes a single case and returns 404 when missing", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const created = await agent.post("/api/cases").send({
      ...DEMO_CASE,
      caseId: "DEL-1",
    });
    expect(created.status).toBe(201);

    const delRes = await agent.delete("/api/cases/DEL-1");
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ deleted: true, id: "DEL-1" });

    expect((await agent.get("/api/cases/DEL-1")).status).toBe(404);
    expect((await agent.delete("/api/cases/DEL-1")).status).toBe(404);
  });

  it("deletes a batch and all of its associated cases", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    const upload = await agent.post("/api/batches").send({
      fileName: "del.csv",
      csv: [
        "caseId,requestDate,transactionId,customerMessage,registerStatus",
        "B-1,2026-11-22,TX-1001,Please refund.,available",
        "B-2,2026-11-22,TX-1002,Please refund.,available",
      ].join("\n"),
    });
    expect(upload.status).toBe(201);
    const batchId = upload.body.batch.id;

    expect((await agent.get("/api/cases")).body).toHaveLength(2);
    const delRes = await agent.delete(`/api/batches/${batchId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ deleted: true, removedCases: 2 });
    expect((await agent.get("/api/cases")).body).toHaveLength(0);
    expect((await agent.get("/api/batches")).body).toHaveLength(0);
  });

  it("clears individual library sections or entire library", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    await agent.post("/api/import").send({
      policies: "id,windowDays,status,authority\nPOL-1,14,active,official",
      transactions: "id,purchaseDate,amount\nTX-1,2026-11-01,100",
      register: "id,transactionId,extensionDays,status\nREG-1,TX-1,7,verified",
    });

    const partial = await agent.delete("/api/library?kind=register");
    expect(partial.status).toBe(200);
    expect(partial.body.counts).toEqual({
      policies: 1,
      transactions: 1,
      register: 0,
    });

    const all = await agent.delete("/api/library");
    expect(all.status).toBe(200);
    expect(all.body.counts).toEqual({
      policies: 0,
      transactions: 0,
      register: 0,
    });
  });

  it("clears live cases only with exact confirm phrase and preserves demo cases", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    await agent.post("/api/seed");
    await agent.post("/api/cases").send({ ...DEMO_CASE, caseId: "LIVE-DEL-1" });

    expect(
      (await agent.post("/api/cases/clear-live").send({ confirm: "WRONG" })).status,
    ).toBe(400);

    const res = await agent
      .post("/api/cases/clear-live")
      .send({ confirm: "DELETE LIVE DATA" });
    expect(res.status).toBe(200);
    expect(res.body.removedCases).toBe(1);

    expect((await agent.get("/api/cases")).body).toHaveLength(0);
    expect((await agent.get("/api/cases?include=demo")).body).toHaveLength(12);
  });

  it("deletes outbox CSV files safely and blocks traversal names", async () => {
    const app = createApp();
    const agent = await loginAgent(app);

    await agent.get("/api/automation/inbox");
    fs.writeFileSync(path.join(outboxDir, "export.csv"), "a,b\n1,2\n", "utf8");

    expect(
      (await agent.delete("/api/automation/outbox/..%2Fstore.json")).status,
    ).toBe(404);

    const del = await agent.delete("/api/automation/outbox/export.csv");
    expect(del.status).toBe(200);
    expect(fs.existsSync(path.join(outboxDir, "export.csv"))).toBe(false);
  });
});
