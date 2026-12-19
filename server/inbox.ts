import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { CaseInput } from "../shared/types";
import {
  buildCaseInputFromLibrary,
  formatBatchExportCsv,
  MAX_BATCH_ROWS,
  parseRequestsCsv,
} from "./batch";
import { appendAudit, saveBatch, type BatchRecord, type StoredCase } from "./store";

export type EvaluateInboxCaseFn = (
  input: CaseInput,
  batchId: string,
) =>
  | { status: 201; body: StoredCase }
  | { status: 500; body: { error: string; details: string[] } };

export interface InboxFileSummary {
  fileName: string;
  batchId: string | null;
  rowCount: number;
  validCount: number;
  errorCount: number;
  outputFile: string;
  status: "processed" | "error";
  message: string;
}

export interface InboxStatus {
  running: boolean;
  intervalMs: number;
  inboxDir: string;
  outboxDir: string;
  pendingFiles: string[];
  outboxFiles: string[];
  lastScanAt: string | null;
  lastProcessedFile: string | null;
  lastBatchId: string | null;
  processedCount: number;
  lastError: string | null;
}

let activeInboxDir = path.resolve(process.cwd(), "data/inbox");
let activeOutboxDir = path.resolve(process.cwd(), "data/outbox");
let watcherTimer: ReturnType<typeof setInterval> | null = null;
let scanning = false;
let watcherIntervalMs = 5000;
let lastScanAt: string | null = null;
let lastProcessedFile: string | null = null;
let lastBatchId: string | null = null;
let processedCount = 0;
let lastError: string | null = null;

export function setInboxDirs(inboxDir: string, outboxDir: string): void {
  activeInboxDir = path.resolve(inboxDir);
  activeOutboxDir = path.resolve(outboxDir);
}

export function getInboxDirs(): { inboxDir: string; outboxDir: string } {
  return { inboxDir: activeInboxDir, outboxDir: activeOutboxDir };
}

function getProcessedDir(): string {
  return path.join(activeInboxDir, "processed");
}

function ensureInboxDirs(): void {
  fs.mkdirSync(activeInboxDir, { recursive: true });
  fs.mkdirSync(getProcessedDir(), { recursive: true });
  fs.mkdirSync(activeOutboxDir, { recursive: true });
}

function listPendingCsvFiles(): string[] {
  ensureInboxDirs();
  return fs
    .readdirSync(activeInboxDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith(".") &&
        entry.name.toLowerCase().endsWith(".csv"),
    )
    .map((entry) => entry.name)
    .sort();
}

function listOutboxFiles(): string[] {
  ensureInboxDirs();
  return fs
    .readdirSync(activeOutboxDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort()
    .reverse()
    .slice(0, 20);
}

function fileTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export function processInboxOnce(
  evaluateCase: EvaluateInboxCaseFn,
): InboxFileSummary[] {
  if (scanning) {
    return [];
  }
  scanning = true;
  lastScanAt = new Date().toISOString();
  const summaries: InboxFileSummary[] = [];

  try {
    ensureInboxDirs();
    const pending = listPendingCsvFiles();

    for (const fileName of pending) {
      const fullPath = path.join(activeInboxDir, fileName);
      const baseName = fileName.replace(/\.csv$/i, "");
      const stamp = fileTimestamp();
      const archivedPath = path.join(getProcessedDir(), `${baseName}-${stamp}.csv`);

      try {
        const csvText = fs.readFileSync(fullPath, "utf8");
        const parsedCsv = parseRequestsCsv(csvText);

        if (parsedCsv.tooLarge || parsedCsv.headerInvalid) {
          const reason = parsedCsv.tooLarge
            ? `Batch exceeds maximum of ${MAX_BATCH_ROWS} rows (got ${parsedCsv.rowCount}).`
            : parsedCsv.errors.map((e) => `Line ${e.line}: ${e.message}`).join("; ");
          const errorFile = `${baseName}-error-${stamp}.txt`;
          fs.writeFileSync(
            path.join(activeOutboxDir, errorFile),
            `File: ${fileName}\nStatus: ERROR\nReason: ${reason}\n`,
            "utf8",
          );
          fs.renameSync(fullPath, archivedPath);
          appendAudit({
            at: new Date().toISOString(),
            caseId: fileName,
            event: "inbox_auto_error",
            source: "live",
            detail: `Auto-drop rejected "${fileName}": ${reason}`,
          });
          lastProcessedFile = fileName;
          lastError = reason;
          processedCount += 1;
          summaries.push({
            fileName,
            batchId: null,
            rowCount: parsedCsv.rowCount,
            validCount: 0,
            errorCount: parsedCsv.errors.length || 1,
            outputFile: errorFile,
            status: "error",
            message: reason,
          });
          continue;
        }

        const batchId = `AUTO-${Date.now()}-${randomUUID().slice(0, 6)}`;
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
          const outcome = evaluateCase(caseInput, batchId);
          if (outcome.status === 500) {
            throw new Error(
              `Engine validation error for ${row.caseId}: ${outcome.body.details.join("; ")}`,
            );
          }
          results.push(outcome.body);
          countsByDecision[outcome.body.result.decision] += 1;
        }

        const batch: BatchRecord = {
          id: batchId,
          createdAt: now,
          fileName: `inbox/${fileName}`,
          rowCount: parsedCsv.rowCount,
          validCount: parsedCsv.rows.length,
          errorCount: parsedCsv.errors.length,
          caseIds: results.map((c) => c.id),
          errors: parsedCsv.errors,
          countsByDecision,
        };
        saveBatch(batch);

        const outputFile = `${baseName}-results-${stamp}.csv`;
        fs.writeFileSync(
          path.join(activeOutboxDir, outputFile),
          formatBatchExportCsv(results),
          "utf8",
        );
        fs.renameSync(fullPath, archivedPath);

        appendAudit({
          at: now,
          caseId: batchId,
          event: "inbox_auto_processed",
          source: "live",
          detail: `Auto-processed "${fileName}": ${batch.validCount} valid, ${batch.errorCount} error(s). Output: outbox/${outputFile}`,
        });

        lastProcessedFile = fileName;
        lastBatchId = batchId;
        lastError = null;
        processedCount += 1;

        summaries.push({
          fileName,
          batchId,
          rowCount: batch.rowCount,
          validCount: batch.validCount,
          errorCount: batch.errorCount,
          outputFile,
          status: "processed",
          message: `Processed ${batch.validCount} row(s), ${batch.errorCount} error(s).`,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unexpected inbox error";
        lastError = message;
        summaries.push({
          fileName,
          batchId: null,
          rowCount: 0,
          validCount: 0,
          errorCount: 1,
          outputFile: "",
          status: "error",
          message,
        });
      }
    }
  } finally {
    scanning = false;
  }

  return summaries;
}

export function startInboxWatcher(
  evaluateCase: EvaluateInboxCaseFn,
  intervalMs = 5000,
): void {
  stopInboxWatcher();
  ensureInboxDirs();
  watcherIntervalMs = intervalMs;
  watcherTimer = setInterval(() => {
    try {
      processInboxOnce(evaluateCase);
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Watcher error";
    }
  }, intervalMs);
  if (typeof watcherTimer.unref === "function") {
    watcherTimer.unref();
  }
}

export function stopInboxWatcher(): void {
  if (watcherTimer) {
    clearInterval(watcherTimer);
    watcherTimer = null;
  }
}

export function deleteOutboxFile(fileName: string): boolean {
  ensureInboxDirs();
  const safeName = path.basename(fileName);
  if (!safeName || safeName !== fileName || safeName.startsWith(".")) {
    return false;
  }
  const fullPath = path.join(activeOutboxDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return false;
  }
  fs.unlinkSync(fullPath);
  return true;
}

export function getInboxStatus(): InboxStatus {
  return {
    running: watcherTimer !== null,
    intervalMs: watcherIntervalMs,
    inboxDir: activeInboxDir,
    outboxDir: activeOutboxDir,
    pendingFiles: listPendingCsvFiles(),
    outboxFiles: listOutboxFiles(),
    lastScanAt,
    lastProcessedFile,
    lastBatchId,
    processedCount,
    lastError,
  };
}
