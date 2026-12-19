import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { CaseInput } from "../shared/types";
import { getLibrary } from "./importer";
import type { StoredCase } from "./store";

export const MAX_BATCH_ROWS = 2000;
export const REQUESTS_CSV_HEADER = [
  "caseId",
  "requestDate",
  "transactionId",
  "customerMessage",
  "registerStatus",
] as const;

export const EXPORT_CSV_HEADER = [
  "caseId",
  "requestDate",
  "transactionId",
  "decision",
  "reasonCode",
  "evidenceIds",
  "missingFields",
  "claimStatuses",
  "status",
  "overrideDecision",
  "reviewerNote",
  "createdAt",
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const RequestRowSchema = z.object({
  caseId: z.string().min(1, "caseId is required"),
  requestDate: z
    .string()
    .refine(isValidIsoDate, "requestDate must be a valid YYYY-MM-DD date"),
  transactionId: z.string().nullable(),
  customerMessage: z.string(),
  registerStatus: z.enum(["available", "unavailable"]),
});

export interface ParsedRequestRow {
  caseId: string;
  requestDate: string;
  transactionId: string | null;
  customerMessage: string;
  registerStatus: "available" | "unavailable";
}

export interface BatchCsvError {
  line: number;
  message: string;
}

export interface ParseRequestsCsvResult {
  rows: ParsedRequestRow[];
  errors: BatchCsvError[];
  rowCount: number;
  headerInvalid: boolean;
  tooLarge: boolean;
}

function zodIssuesToMessage(
  issues: Array<{ path: PropertyKey[]; message: string }>,
): string {
  return issues
    .map((issue) => {
      const field =
        issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ` : "";
      return `${field}${issue.message}`;
    })
    .join("; ");
}

export function parseRequestsCsv(text: string): ParseRequestsCsvResult {
  const cleaned = text.replace(/^\uFEFF/, "");
  if (cleaned.trim().length === 0) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: `Empty CSV file. Expected header: ${REQUESTS_CSV_HEADER.join(",")}`,
        },
      ],
      rowCount: 0,
      headerInvalid: true,
      tooLarge: false,
    };
  }

  let records: string[][];
  try {
    records = parse(cleaned, {
      columns: false,
      skip_empty_lines: false,
      trim: false,
      relax_column_count: true,
    }) as string[][];
  } catch (err) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message:
            err instanceof Error
              ? `CSV parse error: ${err.message}`
              : "Invalid CSV syntax",
        },
      ],
      rowCount: 0,
      headerInvalid: true,
      tooLarge: false,
    };
  }

  const headerRow = (records[0] ?? []).map((h) => h.trim());
  const headerOk =
    headerRow.length === REQUESTS_CSV_HEADER.length &&
    REQUESTS_CSV_HEADER.every((col, idx) => headerRow[idx] === col);

  if (!headerOk) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: `Invalid header "${headerRow.join(",")}". Expected: ${REQUESTS_CSV_HEADER.join(",")}`,
        },
      ],
      rowCount: 0,
      headerInvalid: true,
      tooLarge: false,
    };
  }

  const dataEntries: Array<{ line: number; cells: string[] }> = [];
  for (let i = 1; i < records.length; i++) {
    const rawRow = records[i];
    if (
      rawRow.length === 0 ||
      (rawRow.length === 1 && rawRow[0].trim() === "")
    ) {
      continue;
    }
    dataEntries.push({ line: i + 1, cells: rawRow });
  }

  if (dataEntries.length > MAX_BATCH_ROWS) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: `Batch exceeds maximum of ${MAX_BATCH_ROWS} rows (got ${dataEntries.length}).`,
        },
      ],
      rowCount: dataEntries.length,
      headerInvalid: false,
      tooLarge: true,
    };
  }

  const rows: ParsedRequestRow[] = [];
  const errors: BatchCsvError[] = [];
  const seenCaseIds = new Set<string>();

  for (const { line, cells } of dataEntries) {
    if (cells.length !== REQUESTS_CSV_HEADER.length) {
      errors.push({
        line,
        message: `Expected ${REQUESTS_CSV_HEADER.length} columns, got ${cells.length}`,
      });
      continue;
    }

    const txRaw = cells[2].trim();
    const candidate = {
      caseId: cells[0].trim(),
      requestDate: cells[1].trim(),
      transactionId: txRaw.length > 0 ? txRaw : null,
      customerMessage: cells[3],
      registerStatus: cells[4].trim(),
    };

    const parsed = RequestRowSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({
        line,
        message: zodIssuesToMessage(parsed.error.issues),
      });
      continue;
    }

    if (seenCaseIds.has(parsed.data.caseId)) {
      errors.push({
        line,
        message: `Duplicate caseId "${parsed.data.caseId}"`,
      });
      continue;
    }

    seenCaseIds.add(parsed.data.caseId);
    rows.push(parsed.data);
  }

  return {
    rows,
    errors,
    rowCount: dataEntries.length,
    headerInvalid: false,
    tooLarge: false,
  };
}

export function buildCaseInputFromLibrary(row: ParsedRequestRow): CaseInput {
  const library = getLibrary();
  const activeOfficialPolicies = library.policies.filter(
    (p) => p.status === "active" && p.authority === "official",
  );
  const matchingTransactions =
    row.transactionId !== null
      ? library.transactions.filter((t) => t.id === row.transactionId)
      : [];
  const matchingEntries =
    row.transactionId !== null
      ? library.register.filter((r) => r.transactionId === row.transactionId)
      : [];

  return {
    caseId: row.caseId,
    requestDate: row.requestDate,
    requestType: "refund",
    transactionId: row.transactionId,
    customerMessage: row.customerMessage,
    policies: activeOfficialPolicies,
    transactions: matchingTransactions,
    registerStatus: row.registerStatus,
    registerEntries: matchingEntries,
    ...(row.registerStatus === "available"
      ? { registerSourceId: "REGISTER-MAIN" }
      : {}),
  };
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | null | undefined): string {
  const raw = value ?? "";
  const neutralized = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function formatBatchExportCsv(cases: readonly StoredCase[]): string {
  const lines: string[] = [EXPORT_CSV_HEADER.join(",")];

  for (const item of cases) {
    const claimStatuses = item.factChecks.map((fc) => fc.status).join(", ");
    const row = [
      item.id,
      item.input.requestDate,
      item.input.transactionId ?? "",
      item.result.decision,
      item.result.reasonCode,
      item.result.evidenceIds.join(", "),
      item.result.missingFields.join(", "),
      claimStatuses,
      item.status,
      item.overrideDecision ?? "",
      item.reviewerNote ?? "",
      item.createdAt,
    ];
    lines.push(row.map(escapeCsvCell).join(","));
  }

  return `${lines.join("\n")}\n`;
}
