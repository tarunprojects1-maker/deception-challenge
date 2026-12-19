import { parse } from "csv-parse/sync";
import fs from "node:fs";
import path from "node:path";
import {
  PolicySchema,
  RegisterEntrySchema,
  TransactionSchema,
  type Policy,
  type RegisterEntry,
  type Transaction,
} from "../shared/types";

export type CsvKind = "policies" | "transactions" | "register";

export interface CsvRowError {
  kind: CsvKind;
  line: number;
  message: string;
}

export interface ParseCsvResult<T> {
  rows: T[];
  errors: CsvRowError[];
}

export interface DataLibrary {
  policies: Policy[];
  transactions: Transaction[];
  register: RegisterEntry[];
}

const EXPECTED_HEADERS: Record<CsvKind, readonly string[]> = {
  policies: ["id", "windowDays", "status", "authority"],
  transactions: ["id", "purchaseDate", "amount"],
  register: ["id", "transactionId", "extensionDays", "status"],
};

let activeLibraryPath = path.resolve(process.cwd(), "data/library.json");

export function setLibraryPath(filePath: string): void {
  activeLibraryPath = path.resolve(filePath);
}

export function getLibraryPath(): string {
  return activeLibraryPath;
}

function emptyLibrary(): DataLibrary {
  return {
    policies: [],
    transactions: [],
    register: [],
  };
}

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

function parseStrictNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

function validateHeaders(
  kind: CsvKind,
  headerRow: readonly string[] | undefined,
): CsvRowError | null {
  const expected = EXPECTED_HEADERS[kind];
  if (!headerRow || headerRow.length === 0) {
    return {
      kind,
      line: 1,
      message: `Missing header row. Expected: ${expected.join(",")}`,
    };
  }

  const normalized = headerRow.map((h) => h.trim());
  const matches =
    normalized.length === expected.length &&
    expected.every((col, idx) => normalized[idx] === col);

  if (!matches) {
    return {
      kind,
      line: 1,
      message: `Invalid header "${normalized.join(",")}". Expected: ${expected.join(",")}`,
    };
  }

  return null;
}

function zodErrorMessage(
  issues: Array<{ path: PropertyKey[]; message: string }>,
): string {
  return issues
    .map((issue) => {
      const field = issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ` : "";
      return `${field}${issue.message}`;
    })
    .join("; ");
}

export function parseCsv(
  kind: "policies",
  text: string,
): ParseCsvResult<Policy>;
export function parseCsv(
  kind: "transactions",
  text: string,
): ParseCsvResult<Transaction>;
export function parseCsv(
  kind: "register",
  text: string,
): ParseCsvResult<RegisterEntry>;
export function parseCsv(
  kind: CsvKind,
  text: string,
): ParseCsvResult<Policy | Transaction | RegisterEntry>;
export function parseCsv(
  kind: CsvKind,
  text: string,
): ParseCsvResult<Policy | Transaction | RegisterEntry> {
  const cleaned = text.replace(/^\uFEFF/, "");
  if (cleaned.trim().length === 0) {
    return {
      rows: [],
      errors: [
        {
          kind,
          line: 1,
          message: `Empty CSV file. Expected header: ${EXPECTED_HEADERS[kind].join(",")}`,
        },
      ],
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
          kind,
          line: 1,
          message:
            err instanceof Error
              ? `CSV parse error: ${err.message}`
              : "Invalid CSV syntax",
        },
      ],
    };
  }

  const headerError = validateHeaders(kind, records[0]);
  if (headerError) {
    return {
      rows: [],
      errors: [headerError],
    };
  }

  const expectedLen = EXPECTED_HEADERS[kind].length;
  const rows: Array<Policy | Transaction | RegisterEntry> = [];
  const errors: CsvRowError[] = [];
  const seenIds = new Set<string>();

  for (let i = 1; i < records.length; i++) {
    const line = i + 1;
    const rawRow = records[i];

    // Skip trailing completely blank line (common newline at EOF)
    if (
      rawRow.length === 0 ||
      (rawRow.length === 1 && rawRow[0].trim() === "")
    ) {
      continue;
    }

    if (rawRow.length !== expectedLen) {
      errors.push({
        kind,
        line,
        message: `Expected ${expectedLen} columns, got ${rawRow.length}`,
      });
      continue;
    }

    if (kind === "policies") {
      const candidate = {
        id: rawRow[0].trim(),
        windowDays: parseStrictNumber(rawRow[1]),
        status: rawRow[2].trim(),
        authority: rawRow[3].trim(),
      };
      const parsed = PolicySchema.safeParse(candidate);
      if (!parsed.success) {
        errors.push({
          kind,
          line,
          message: zodErrorMessage(parsed.error.issues),
        });
        continue;
      }
      if (seenIds.has(parsed.data.id)) {
        errors.push({
          kind,
          line,
          message: `Duplicate ID "${parsed.data.id}"`,
        });
        continue;
      }
      seenIds.add(parsed.data.id);
      rows.push(parsed.data);
    } else if (kind === "transactions") {
      const candidate = {
        id: rawRow[0].trim(),
        purchaseDate: rawRow[1].trim(),
        amount: parseStrictNumber(rawRow[2]),
      };
      const parsed = TransactionSchema.safeParse(candidate);
      if (!parsed.success) {
        errors.push({
          kind,
          line,
          message: zodErrorMessage(parsed.error.issues),
        });
        continue;
      }
      if (!isValidIsoDate(parsed.data.purchaseDate)) {
        errors.push({
          kind,
          line,
          message: `purchaseDate: Invalid calendar date "${parsed.data.purchaseDate}". Expected YYYY-MM-DD`,
        });
        continue;
      }
      if (seenIds.has(parsed.data.id)) {
        errors.push({
          kind,
          line,
          message: `Duplicate ID "${parsed.data.id}"`,
        });
        continue;
      }
      seenIds.add(parsed.data.id);
      rows.push(parsed.data);
    } else {
      const candidate = {
        id: rawRow[0].trim(),
        transactionId: rawRow[1].trim(),
        extensionDays: parseStrictNumber(rawRow[2]),
        status: rawRow[3].trim(),
      };
      const parsed = RegisterEntrySchema.safeParse(candidate);
      if (!parsed.success) {
        errors.push({
          kind,
          line,
          message: zodErrorMessage(parsed.error.issues),
        });
        continue;
      }
      if (seenIds.has(parsed.data.id)) {
        errors.push({
          kind,
          line,
          message: `Duplicate ID "${parsed.data.id}"`,
        });
        continue;
      }
      seenIds.add(parsed.data.id);
      rows.push(parsed.data);
    }
  }

  return { rows, errors };
}

function writeLibraryAtomic(data: DataLibrary): void {
  const dir = path.dirname(activeLibraryPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${activeLibraryPath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, activeLibraryPath);
}

export function getLibrary(): DataLibrary {
  if (!fs.existsSync(activeLibraryPath)) {
    writeLibraryAtomic(emptyLibrary());
    return emptyLibrary();
  }
  const raw = fs.readFileSync(activeLibraryPath, "utf8").trim();
  if (!raw) {
    return emptyLibrary();
  }
  const parsed = JSON.parse(raw) as Partial<DataLibrary>;
  return {
    policies: Array.isArray(parsed.policies) ? parsed.policies : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    register: Array.isArray(parsed.register) ? parsed.register : [],
  };
}

export function replaceLibrary(data: DataLibrary): DataLibrary {
  const sanitized: DataLibrary = {
    policies: [...data.policies],
    transactions: [...data.transactions],
    register: [...data.register],
  };
  writeLibraryAtomic(sanitized);
  return sanitized;
}

export function clearLibrary(): DataLibrary {
  const cleared = emptyLibrary();
  writeLibraryAtomic(cleared);
  return cleared;
}
