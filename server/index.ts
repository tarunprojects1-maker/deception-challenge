import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import {
  CaseInputSchema,
  type CaseInput,
  type EngineResult,
} from "../shared/types";
import { extractClaims } from "./claims";
import { decide } from "./engine";
import { validateResult } from "./validate";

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
