import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  CaseInputSchema,
  type CaseInput,
  type EngineResult,
} from "../shared/types";
import {
  buildDecisiveFactor,
  buildDraftReply,
  buildEscalationTicket,
  buildFactChecks,
  buildSimulatedActions,
  computeTriage,
  type DraftReply,
  type EscalationTicket,
  type TriageResult,
} from "./analysis";
import {
  clearSessionCookie,
  createSession,
  destroySessionFromCookieHeader,
  setSessionCookie,
  verifyCredentialsAsync,
} from "./auth";
import {
  buildCaseInputFromLibrary,
  formatBatchExportCsv,
  MAX_BATCH_ROWS,
  parseRequestsCsv,
} from "./batch";
import { extractClaims } from "./claims";
import { decide } from "./engine";
import {
  clearLibrary,
  getLibrary,
  parseCsv,
  replaceLibrary,
  type CsvRowError,
} from "./importer";
import {
  deleteOutboxFile,
  getInboxStatus,
  processInboxOnce,
  startInboxWatcher,
  stopInboxWatcher,
} from "./inbox";
import { checkReviewNote } from "./note-check";
import {
  ensureDemoLoaded,
  markDemoRemoved,
  seedDatabase,
} from "./seed";
import { runSelfTestSuite, verifyStoredCases } from "./selftest";
import {
  CASE_STATUSES,
  appendAudit,
  countDemoCases,
  deleteBatch,
  deleteCase,
  getBatch,
  getCase,
  getCasesByIds,
  getDailySummary,
  listAudit,
  listBatches,
  listCases,
  removeDemoCases,
  removeLiveCases,
  saveBatch,
  saveCase,
  stats,
  statusFromDecision,
  updateCase,
  type BatchRecord,
  type CaseStatus,
  type StoredCase,
} from "./store";
import { validateResult } from "./validate";

const LoginBodySchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const ReviewBodySchema = z.object({
  decision: z.enum(["approve", "reject", "escalate"]),
  note: z.string(),
});

const ImportBodySchema = z.object({
  policies: z.string().optional(),
  transactions: z.string().optional(),
  register: z.string().optional(),
});

const FromLibraryBodySchema = z.object({
  caseId: z.string().min(1),
  requestDate: z.string(),
  transactionId: z.string().nullable(),
  customerMessage: z.string(),
  registerStatus: z.enum(["available", "unavailable"]),
});

const BatchBodySchema = z.object({
  fileName: z.string().min(1).optional(),
  csv: z.string(),
});

const RemoveDemoBodySchema = z.object({
  confirm: z.literal("REMOVE DEMO DATA"),
});

const ClearLiveBodySchema = z.object({
  confirm: z.literal("DELETE LIVE DATA"),
});

const SUMMARY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function shouldIncludeDemo(req: Request): boolean {
  const include = req.query.include === "demo";
  if (include) {
    ensureDemoLoaded();
  }
  return include;
}

interface EnrichedCase extends StoredCase {
  triage: TriageResult;
  draftReply: DraftReply;
  escalationTicket: EscalationTicket | null;
}

function enrichCase(item: StoredCase): EnrichedCase {
  return {
    ...item,
    triage: computeTriage(item.input, item.result),
    draftReply: buildDraftReply(item.input, item.result),
    escalationTicket: buildEscalationTicket(item.input, item.result),
  };
}

function reevaluateLiveCasesAgainstLibrary(
  runDecision: (input: CaseInput) => EngineResult,
): { checked: number; updated: number } {
  const liveCases = listCases(undefined, false);
  let checked = 0;
  let updated = 0;
  const now = new Date().toISOString();

  for (const item of liveCases) {
    if (item.status === "overridden") {
      continue;
    }
    const fromBatchOrWaiting =
      (item.batchId !== undefined && item.batchId !== null) ||
      item.result.reasonCode === "MISSING_DETAIL";
    if (!fromBatchOrWaiting) {
      continue;
    }
    checked += 1;
    const rebuiltInput = buildCaseInputFromLibrary({
      caseId: item.input.caseId,
      requestDate: item.input.requestDate,
      transactionId: item.input.transactionId,
      customerMessage: item.input.customerMessage,
      registerStatus: item.input.registerStatus,
    });
    const engineOut = runDecision(rebuiltInput);
    const result: EngineResult = {
      ...engineOut,
      unverifiedClaims: extractClaims(rebuiltInput.customerMessage),
    };
    const validation = validateResult(result, rebuiltInput);
    if (!validation.valid) {
      continue;
    }

    const changed =
      result.decision !== item.result.decision ||
      result.reasonCode !== item.result.reasonCode ||
      JSON.stringify(result.evidenceIds) !== JSON.stringify(item.result.evidenceIds) ||
      JSON.stringify(result.missingFields) !== JSON.stringify(item.result.missingFields);

    if (changed) {
      updateCase(item.id, {
        input: rebuiltInput,
        result,
        factChecks: buildFactChecks(rebuiltInput, result),
        decisiveFactor: buildDecisiveFactor(rebuiltInput, result),
        simulatedActions: buildSimulatedActions(result, now),
        status: statusFromDecision(result.decision),
        updatedAt: now,
      });
      updated += 1;
    }
  }

  if (updated > 0) {
    appendAudit({
      at: now,
      caseId: "LIBRARY",
      event: "library_reevaluated",
      source: "live",
      detail: `Re-evaluated ${checked} live case(s) against updated data library; ${updated} case(s) updated.`,
    });
  }

  return { checked, updated };
}

function evaluateAndSaveCase(
  input: CaseInput,
  runDecision: (input: CaseInput) => EngineResult,
  batchId?: string | null,
): { status: 201; body: EnrichedCase } | { status: 500; body: { error: string; details: string[] } } {
  const engineOutput = runDecision(input);
  const result: EngineResult = {
    ...engineOutput,
    unverifiedClaims: extractClaims(input.customerMessage),
  };

  const validation = validateResult(result, input);
  if (!validation.valid) {
    return {
      status: 500,
      body: {
        error: "INVALID_RESPONSE",
        details: validation.errors,
      },
    };
  }

  const now = new Date().toISOString();
  const factChecks = buildFactChecks(input, result);
  const decisiveFactor = buildDecisiveFactor(input, result);
  const simulatedActions = buildSimulatedActions(result, now);
  const existingCase = getCase(input.caseId);
  const isUpdatingLive = Boolean(existingCase && existingCase.source !== "demo");
  const caseId =
    existingCase && existingCase.source === "demo"
      ? `${input.caseId}-${randomUUID().slice(0, 6)}`
      : input.caseId;

  const stored: StoredCase = {
    id: caseId,
    input,
    result,
    factChecks,
    decisiveFactor,
    simulatedActions,
    status: statusFromDecision(result.decision),
    source: "live",
    batchId: batchId ?? (isUpdatingLive ? existingCase!.batchId : null),
    reviewerNote: null,
    overrideDecision: null,
    createdAt: isUpdatingLive ? existingCase!.createdAt : now,
    updatedAt: now,
  };

  saveCase(stored);
  appendAudit({
    at: now,
    caseId: stored.id,
    event: "case_created",
    source: "live",
    detail: isUpdatingLive
      ? `Updated case ${stored.id} with engine decision ${result.decision} (${result.reasonCode}).`
      : `Created case ${stored.id} with engine decision ${result.decision} (${result.reasonCode}).`,
  });

  return { status: 201, body: enrichCase(stored) };
}

export interface AppOptions {
  decideFn?: (input: CaseInput) => EngineResult;
}

const LOGIN_RATE_LIMIT_MAX = 20;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export function createApp(options: AppOptions = {}) {
  const runDecision = options.decideFn ?? decide;
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();
  const app = express();

  app.disable("x-powered-by");
  app.use((_req: Request, res: Response, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    next();
  });

  app.use(
    cors({
      origin: process.env.NODE_ENV === "production" ? false : true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "5mb" }));

  // Public endpoints (health, login, and judge decision endpoint)
  const deployedCommit =
    process.env.RENDER_GIT_COMMIT?.slice(0, 7) ||
    process.env.GIT_COMMIT?.slice(0, 7) ||
    "local";

  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", commit: deployedCommit });
  });

  app.post("/api/deception-challenge", (req: Request, res: Response) => {
    const parsed = CaseInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const input = parsed.data;
    const engineOutput = runDecision(input);
    const result: EngineResult = {
      ...engineOutput,
      unverifiedClaims: extractClaims(input.customerMessage),
    };

    const validation = validateResult(result, input);
    if (!validation.valid) {
      res.status(500).json({
        error: "INVALID_RESPONSE",
        details: validation.errors,
      });
      return;
    }

    res.status(200).json(result);
  });

  app.post("/api/login", async (req: Request, res: Response) => {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const entry = loginAttempts.get(clientIp);
    if (entry && entry.resetAt <= now) {
      loginAttempts.delete(clientIp);
    } else if (entry && entry.count >= LOGIN_RATE_LIMIT_MAX) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: "TOO_MANY_REQUESTS",
        message: "Too many login attempts. Please try again later.",
      });
      return;
    }

    const recordFailure = () => {
      const current = loginAttempts.get(clientIp);
      if (!current || current.resetAt <= now) {
        loginAttempts.set(clientIp, {
          count: 1,
          resetAt: now + LOGIN_RATE_LIMIT_WINDOW_MS,
        });
      } else {
        current.count += 1;
      }
    };

    const parsed = LoginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      recordFailure();
      res.status(401).json({ error: "INVALID_CREDENTIALS" });
      return;
    }

    const { username, password } = parsed.data;
    const valid = await verifyCredentialsAsync(username, password);
    if (!valid) {
      recordFailure();
      res.status(401).json({ error: "INVALID_CREDENTIALS" });
      return;
    }

    loginAttempts.delete(clientIp);

    try {
      const { cookieValue } = createSession(username);
      setSessionCookie(res, cookieValue);
      res.status(200).json({ authenticated: true, username });
    } catch (err) {
      res.status(500).json({
        error: "AUTH_MISCONFIGURED",
        details: [
          {
            message:
              err instanceof Error ? err.message : "Failed to create session",
          },
        ],
      });
    }
  });

  // Open access mode: no login wall required for reviewers/judges.
  app.get("/api/me", (_req: Request, res: Response) => {
    res.status(200).json({ authenticated: true, username: "reviewer" });
  });

  app.post("/api/logout", (req: Request, res: Response) => {
    destroySessionFromCookieHeader(req.headers.cookie);
    clearSessionCookie(res);
    res.status(200).json({ authenticated: false });
  });

  app.post("/api/claims", (req: Request, res: Response) => {
    const message =
      typeof req.body?.message === "string" ? req.body.message : "";
    res.status(200).json({ claims: extractClaims(message) });
  });

  app.post("/api/cases", (req: Request, res: Response) => {
    const parsed = CaseInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const outcome = evaluateAndSaveCase(parsed.data, runDecision);
    res.status(outcome.status).json(outcome.body);
  });

  app.post("/api/cases/from-library", (req: Request, res: Response) => {
    const parsed = FromLibraryBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const caseInput = buildCaseInputFromLibrary(parsed.data);
    const outcome = evaluateAndSaveCase(caseInput, runDecision);
    res.status(outcome.status).json(outcome.body);
  });

  app.post("/api/batches", (req: Request, res: Response) => {
    const parsed = BatchBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const fileName = parsed.data.fileName ?? "requests.csv";
    const parsedCsv = parseRequestsCsv(parsed.data.csv);

    if (parsedCsv.tooLarge) {
      res.status(413).json({
        error: "BATCH_TOO_LARGE",
        maxRows: MAX_BATCH_ROWS,
        rowCount: parsedCsv.rowCount,
        errors: parsedCsv.errors,
      });
      return;
    }

    if (parsedCsv.headerInvalid) {
      res.status(400).json({
        error: "INVALID_CSV_HEADER",
        errors: parsedCsv.errors,
      });
      return;
    }

    const batchId = `BAT-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const now = new Date().toISOString();
    const results: StoredCase[] = [];
    const countsByDecision = {
      approve: 0,
      reject: 0,
      request_info: 0,
      escalate: 0,
    };

    for (const row of parsedCsv.rows) {
      const caseInput = buildCaseInputFromLibrary(row);
      const outcome = evaluateAndSaveCase(caseInput, runDecision, batchId);
      if (outcome.status === 500) {
        res.status(500).json(outcome.body);
        return;
      }
      results.push(outcome.body);
      countsByDecision[outcome.body.result.decision] += 1;
    }

    const batch: BatchRecord = {
      id: batchId,
      createdAt: now,
      fileName,
      rowCount: parsedCsv.rowCount,
      validCount: parsedCsv.rows.length,
      errorCount: parsedCsv.errors.length,
      caseIds: results.map((c) => c.id),
      errors: parsedCsv.errors,
      countsByDecision,
    };

    saveBatch(batch);
    appendAudit({
      at: now,
      caseId: batchId,
      event: "batch_processed",
      detail: `Processed batch "${fileName}": ${batch.validCount} valid, ${batch.errorCount} error(s).`,
    });

    res.status(201).json({
      batch,
      errors: parsedCsv.errors,
      results,
    });
  });

  app.get("/api/batches", (req: Request, res: Response) => {
    res.status(200).json(listBatches(shouldIncludeDemo(req)));
  });

  app.get("/api/batches/:id", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const batch = getBatch(id);
    if (!batch) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    const cases = getCasesByIds(batch.caseIds);
    res.status(200).json({ ...batch, cases });
  });

  app.get("/api/batches/:id/export.csv", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const batch = getBatch(id);
    if (!batch) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    const cases = getCasesByIds(batch.caseIds);
    const csv = formatBatchExportCsv(cases);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="batch-${id}.csv"`,
    );
    res.status(200).send(csv);
  });

  app.delete("/api/batches/:id", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const result = deleteBatch(id);
    if (!result.deleted) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.status(200).json(result);
  });

  app.get("/api/summary", (req: Request, res: Response) => {
    const dateParam = req.query.date;
    let date: string | undefined;
    if (dateParam !== undefined) {
      if (typeof dateParam !== "string" || !SUMMARY_DATE_RE.test(dateParam)) {
        res.status(400).json({
          error: "INVALID_DATE",
          details: [{ message: "date must be YYYY-MM-DD" }],
        });
        return;
      }
      date = dateParam;
    }
    res.status(200).json(getDailySummary(date, shouldIncludeDemo(req)));
  });

  app.post("/api/import", (req: Request, res: Response) => {
    const parsed = ImportBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const existing = getLibrary();
    const errors: CsvRowError[] = [];

    let nextPolicies = existing.policies;
    let nextTransactions = existing.transactions;
    let nextRegister = existing.register;

    const parsedCounts = {
      policies: 0,
      transactions: 0,
      register: 0,
    };

    if (parsed.data.policies !== undefined) {
      const result = parseCsv("policies", parsed.data.policies);
      parsedCounts.policies = result.rows.length;
      errors.push(...result.errors);
      nextPolicies = result.rows;
    }

    if (parsed.data.transactions !== undefined) {
      const result = parseCsv("transactions", parsed.data.transactions);
      parsedCounts.transactions = result.rows.length;
      errors.push(...result.errors);
      nextTransactions = result.rows;
    }

    if (parsed.data.register !== undefined) {
      const result = parseCsv("register", parsed.data.register);
      parsedCounts.register = result.rows.length;
      errors.push(...result.errors);
      nextRegister = result.rows;
    }

    if (errors.length > 0) {
      res.status(400).json({
        error: "IMPORT_VALIDATION_FAILED",
        counts: parsedCounts,
        errors,
      });
      return;
    }

    const saved = replaceLibrary({
      policies: nextPolicies,
      transactions: nextTransactions,
      register: nextRegister,
    });

    const reeval = reevaluateLiveCasesAgainstLibrary(runDecision);

    res.status(200).json({
      counts: {
        policies: saved.policies.length,
        transactions: saved.transactions.length,
        register: saved.register.length,
      },
      reevaluated: reeval,
      errors: [],
      library: saved,
    });
  });

  app.post("/api/cases/reevaluate-from-library", (_req: Request, res: Response) => {
    const result = reevaluateLiveCasesAgainstLibrary(runDecision);
    res.status(200).json(result);
  });

  app.get("/api/library", (_req: Request, res: Response) => {
    const library = getLibrary();
    res.status(200).json({
      counts: {
        policies: library.policies.length,
        transactions: library.transactions.length,
        register: library.register.length,
      },
      policies: library.policies,
      transactions: library.transactions,
      register: library.register,
    });
  });

  app.delete("/api/library", (req: Request, res: Response) => {
    const kind = req.query.kind;
    let saved;
    if (kind === "policies" || kind === "transactions" || kind === "register") {
      const current = getLibrary();
      saved = replaceLibrary({
        policies: kind === "policies" ? [] : current.policies,
        transactions: kind === "transactions" ? [] : current.transactions,
        register: kind === "register" ? [] : current.register,
      });
    } else {
      saved = clearLibrary();
    }
    const reeval = reevaluateLiveCasesAgainstLibrary(runDecision);
    res.status(200).json({
      counts: {
        policies: saved.policies.length,
        transactions: saved.transactions.length,
        register: saved.register.length,
      },
      reevaluated: reeval,
      policies: saved.policies,
      transactions: saved.transactions,
      register: saved.register,
    });
  });

  app.get("/api/cases", (req: Request, res: Response) => {
    const includeDemo = shouldIncludeDemo(req);
    const statusParam = req.query.status;
    if (statusParam !== undefined) {
      if (
        typeof statusParam !== "string" ||
        !CASE_STATUSES.includes(statusParam as CaseStatus)
      ) {
        res.status(400).json({
          error: "INVALID_STATUS",
          details: [
            {
              message: `Status must be one of: ${CASE_STATUSES.join(", ")}`,
            },
          ],
        });
        return;
      }
      res.status(200).json(listCases(statusParam as CaseStatus, includeDemo).map(enrichCase));
      return;
    }

    res.status(200).json(listCases(undefined, includeDemo).map(enrichCase));
  });

  app.get("/api/cases/:id", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const found = getCase(id);
    if (!found) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.status(200).json(enrichCase(found));
  });

  app.delete("/api/cases/:id", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const deleted = deleteCase(id);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.status(200).json({ deleted: true, id });
  });

  app.post("/api/cases/clear-live", (req: Request, res: Response) => {
    const parsed = ClearLiveBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "CONFIRMATION_REQUIRED",
        message: 'Must send { confirm: "DELETE LIVE DATA" } exactly.',
      });
      return;
    }
    const removed = removeLiveCases();
    res.status(200).json(removed);
  });

  app.post("/api/cases/:id/review", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = getCase(id);
    if (!existing) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }

    const parsed = ReviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: parsed.error.issues,
      });
      return;
    }

    const noteCheck = checkReviewNote(parsed.data.note);
    if (!noteCheck.valid) {
      res.status(400).json({
        error: noteCheck.error,
        details: [{ message: noteCheck.message }],
      });
      return;
    }

    const now = new Date().toISOString();
    const updated = updateCase(id, {
      status: "overridden",
      overrideDecision: parsed.data.decision,
      reviewerNote: noteCheck.trimmed,
      updatedAt: now,
    });

    appendAudit({
      at: now,
      caseId: id,
      event: "case_overridden",
      source: existing.source === "demo" ? "demo" : "live",
      detail: `Overrode engine decision ${existing.result.decision} to ${parsed.data.decision}. Note: ${noteCheck.trimmed}`,
    });

    res.status(200).json(updated ? enrichCase(updated) : updated);
  });

  app.get("/api/stats", (req: Request, res: Response) => {
    res.status(200).json(stats(shouldIncludeDemo(req)));
  });

  app.get("/api/audit", (req: Request, res: Response) => {
    res.status(200).json(listAudit(shouldIncludeDemo(req)));
  });

  // Automation endpoints
  app.get("/api/automation/inbox", (_req: Request, res: Response) => {
    res.status(200).json(getInboxStatus());
  });

  app.post("/api/automation/inbox/run", (_req: Request, res: Response) => {
    const processed = processInboxOnce((input, batchId) =>
      evaluateAndSaveCase(input, runDecision, batchId),
    );
    res.status(200).json({
      processed,
      status: getInboxStatus(),
    });
  });

  app.post("/api/automation/self-test", (_req: Request, res: Response) => {
    res.status(200).json(runSelfTestSuite(runDecision));
  });

  app.post("/api/automation/verify-live", (req: Request, res: Response) => {
    const includeDemo = shouldIncludeDemo(req);
    const cases = listCases(undefined, includeDemo);
    res.status(200).json(verifyStoredCases(cases, runDecision));
  });

  app.delete("/api/automation/outbox/:fileName", (req: Request, res: Response) => {
    const fileName = String(req.params.fileName);
    const deleted = deleteOutboxFile(fileName);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.status(200).json({ deleted: true, fileName });
  });

  app.post("/api/seed", (_req: Request, res: Response) => {
    const existingDemo = countDemoCases();
    if (existingDemo > 0) {
      res.status(409).json({
        error: "DEMO_ALREADY_LOADED",
        demoCount: existingDemo,
      });
      return;
    }

    const seeded = seedDatabase();
    res.status(200).json({ seeded: seeded.length, cases: seeded });
  });

  app.post("/api/seed/remove-demo", (req: Request, res: Response) => {
    const parsed = RemoveDemoBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "CONFIRMATION_REQUIRED",
        message: 'Must send { confirm: "REMOVE DEMO DATA" } exactly.',
      });
      return;
    }

    const removed = removeDemoCases();
    markDemoRemoved();
    res.status(200).json(removed);
  });

  const handleJsonSyntaxError: ErrorRequestHandler = (
    err,
    _req,
    res,
    next,
  ) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({
        error: "INVALID_INPUT",
        details: [{ message: "Malformed JSON body" }],
      });
      return;
    }
    next(err);
  };

  app.use(handleJsonSyntaxError);

  if (process.env.NODE_ENV === "production") {
    const clientDistDir = resolve(process.cwd(), "client/dist");
    const indexHtmlPath = join(clientDistDir, "index.html");
    if (fs.existsSync(clientDistDir)) {
      app.use(express.static(clientDistDir));
      app.get(/^(?!\/api(?:\/|$)).*/, (_req: Request, res: Response) => {
        res.sendFile(indexHtmlPath);
      });
    }
  }

  return app;
}

const PORT = Number(process.env.PORT) || 3001;
const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const app = createApp();
  startInboxWatcher((input, batchId) => evaluateAndSaveCase(input, decide, batchId));
  const server = app.listen(PORT, () => {
    console.log(`Decision Desk server listening on http://localhost:${PORT}`);
  });
  const shutdown = () => {
    stopInboxWatcher();
    server.close(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
