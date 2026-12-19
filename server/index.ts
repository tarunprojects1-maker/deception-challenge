import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { z } from "zod";
import {
  CaseInputSchema,
  type CaseInput,
  type EngineResult,
} from "../shared/types";
import {
  buildDecisiveFactor,
  buildFactChecks,
  buildSimulatedActions,
} from "./analysis";
import { extractClaims } from "./claims";
import { decide } from "./engine";
import { seedDatabase } from "./seed";
import {
  CASE_STATUSES,
  appendAudit,
  getCase,
  listAudit,
  listCases,
  saveCase,
  stats,
  statusFromDecision,
  updateCase,
  type CaseStatus,
  type StoredCase,
} from "./store";
import { validateResult } from "./validate";

const ReviewBodySchema = z.object({
  decision: z.enum(["approve", "reject", "escalate"]),
  note: z.string().trim().min(1, "Review note must not be empty"),
});

export interface AppOptions {
  decideFn?: (input: CaseInput) => EngineResult;
}

export function createApp(options: AppOptions = {}) {
  const runDecision = options.decideFn ?? decide;
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok" });
  });

  app.post("/api/claims", (req: Request, res: Response) => {
    const message =
      typeof req.body?.message === "string" ? req.body.message : "";
    res.status(200).json({ claims: extractClaims(message) });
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

  app.post("/api/cases", (req: Request, res: Response) => {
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

    const now = new Date().toISOString();
    const factChecks = buildFactChecks(input, result);
    const decisiveFactor = buildDecisiveFactor(input, result);
    const simulatedActions = buildSimulatedActions(result, now);
    const caseId = getCase(input.caseId)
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
      reviewerNote: null,
      overrideDecision: null,
      createdAt: now,
      updatedAt: now,
    };

    saveCase(stored);
    appendAudit({
      at: now,
      caseId: stored.id,
      event: "case_created",
      detail: `Created case ${stored.id} with engine decision ${result.decision} (${result.reasonCode}).`,
    });

    res.status(201).json(stored);
  });

  app.get("/api/cases", (req: Request, res: Response) => {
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
      res.status(200).json(listCases(statusParam as CaseStatus));
      return;
    }

    res.status(200).json(listCases());
  });

  app.get("/api/cases/:id", (req: Request, res: Response) => {
    const id = String(req.params.id);
    const found = getCase(id);
    if (!found) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.status(200).json(found);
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

    const now = new Date().toISOString();
    const updated = updateCase(id, {
      status: "overridden",
      overrideDecision: parsed.data.decision,
      reviewerNote: parsed.data.note,
      updatedAt: now,
    });

    appendAudit({
      at: now,
      caseId: id,
      event: "case_overridden",
      detail: `Overrode engine decision ${existing.result.decision} to ${parsed.data.decision}. Note: ${parsed.data.note}`,
    });

    res.status(200).json(updated);
  });

  app.get("/api/stats", (_req: Request, res: Response) => {
    res.status(200).json(stats());
  });

  app.get("/api/audit", (_req: Request, res: Response) => {
    res.status(200).json(listAudit());
  });

  app.post("/api/seed", (_req: Request, res: Response) => {
    const seeded = seedDatabase();
    res.status(200).json({ seeded: seeded.length, cases: seeded });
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

  return app;
}

const PORT = Number(process.env.PORT) || 3001;
const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Decision Desk server listening on http://localhost:${PORT}`);
  });
}
