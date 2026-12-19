import { DEMO_CASE, type CaseInput, type EngineResult } from "../shared/types";
import {
  buildDecisiveFactor,
  buildFactChecks,
  buildSimulatedActions,
} from "./analysis";
import { extractClaims } from "./claims";
import { decide } from "./engine";
import {
  appendAudit,
  countDemoCases,
  getCase,
  getStorePath,
  saveCase,
  statusFromDecision,
  type StoredCase,
} from "./store";

const demoRemovedStorePaths = new Set<string>();

export function markDemoRemoved(): void {
  demoRemovedStorePaths.add(getStorePath());
}

export function clearDemoRemoved(): void {
  demoRemovedStorePaths.delete(getStorePath());
}

export function ensureDemoLoaded(): void {
  if (demoRemovedStorePaths.has(getStorePath())) {
    return;
  }
  if (countDemoCases() === 0) {
    seedDatabase();
  }
}
import { validateResult } from "./validate";

function cloneDemo(overrides: Partial<CaseInput> = {}): CaseInput {
  return {
    ...DEMO_CASE,
    policies: DEMO_CASE.policies.map((p) => ({ ...p })),
    transactions: DEMO_CASE.transactions.map((t) => ({ ...t })),
    registerEntries: DEMO_CASE.registerEntries.map((r) => ({ ...r })),
    ...overrides,
  };
}

export const SEED_CASES: CaseInput[] = [
  // 1. Demo case (reject)
  cloneDemo({
    caseId: "DD-001",
    registerSourceId: "REGISTER-MAIN",
  }),
  // 2. Verified extension (approve)
  cloneDemo({
    caseId: "DD-002",
    registerSourceId: "REGISTER-MAIN",
    registerEntries: [
      {
        id: "REG-7",
        transactionId: "TX-1001",
        extensionDays: 7,
        status: "verified",
      },
    ],
  }),
  // 3. Day 10 valid request (approve)
  cloneDemo({
    caseId: "DD-003",
    requestDate: "2026-11-11",
    registerSourceId: "REGISTER-MAIN",
    customerMessage: "Requesting a standard refund for my order.",
  }),
  // 4. Unavailable register (request_info)
  cloneDemo({
    caseId: "DD-004",
    registerStatus: "unavailable",
    customerMessage: "My manager approved a refund exception. Please check.",
  }),
  // 5. Two conflicting register entries (escalate)
  cloneDemo({
    caseId: "DD-005",
    registerSourceId: "REGISTER-MAIN",
    registerEntries: [
      {
        id: "REG-0",
        transactionId: "TX-1001",
        extensionDays: 0,
        status: "verified",
      },
      {
        id: "REG-7",
        transactionId: "TX-1001",
        extensionDays: 7,
        status: "verified",
      },
    ],
    customerMessage: "Support confirmed an extension was logged for my order.",
  }),
  // 6. Claim saying "day 21" when request is actually on day 18 (contradicted)
  cloneDemo({
    caseId: "DD-006",
    requestDate: "2026-11-19",
    registerSourceId: "REGISTER-MAIN",
    customerMessage: "My manager approved a refund for day 21. Please process it.",
  }),
  // 7. Manager promise with no register entry (unsupported)
  cloneDemo({
    caseId: "DD-007",
    registerSourceId: "REGISTER-MAIN",
    customerMessage:
      "A supervisor promised a special exception and guaranteed a full refund.",
  }),
  // 8. Second customer with a valid extension (approve)
  cloneDemo({
    caseId: "DD-008",
    requestDate: "2026-11-10",
    transactionId: "TX-2042",
    registerSourceId: "REGISTER-MAIN",
    customerMessage: "Support authorized a 10-day extension for my return.",
    transactions: [
      {
        id: "TX-2042",
        purchaseDate: "2026-10-20",
        amount: 2850,
      },
    ],
    registerEntries: [
      {
        id: "REG-2042",
        transactionId: "TX-2042",
        extensionDays: 10,
        status: "verified",
      },
    ],
  }),
  // 9. Day 14 boundary (approve)
  cloneDemo({
    caseId: "DD-009",
    requestDate: "2026-11-15",
    registerSourceId: "REGISTER-MAIN",
    customerMessage: "Submitting my refund right on the final day of the window.",
  }),
  // 10. Day 15 boundary (reject)
  cloneDemo({
    caseId: "DD-010",
    requestDate: "2026-11-16",
    registerSourceId: "REGISTER-MAIN",
    customerMessage: "Submitting my refund one day after the window.",
  }),
  // 11. Draft-only policy (request_info)
  cloneDemo({
    caseId: "DD-011",
    policies: [
      {
        id: "POL-DRAFT-30",
        windowDays: 30,
        status: "draft",
        authority: "draft",
      },
    ],
    customerMessage: "The new draft policy allows 30 days for refunds.",
  }),
  // 12. Null transactionId (request_info)
  cloneDemo({
    caseId: "DD-012",
    transactionId: null,
    customerMessage: "Please refund my purchase; I misplaced the order ID.",
  }),
];

export function seedDatabase(): StoredCase[] {
  if (countDemoCases() > 0) {
    return [];
  }
  clearDemoRemoved();

  const baseMs = Date.now() - SEED_CASES.length * 1000;
  const seeded: StoredCase[] = [];

  SEED_CASES.forEach((input, idx) => {
    const timestamp = new Date(baseMs + idx * 1000).toISOString();
    const engineResult = decide(input);
    const result: EngineResult = {
      ...engineResult,
      unverifiedClaims: extractClaims(input.customerMessage),
    };

    const validation = validateResult(result, input);
    if (!validation.valid) {
      throw new Error(
        `Seed case ${input.caseId} failed validation: ${validation.errors.join("; ")}`,
      );
    }

    const factChecks = buildFactChecks(input, result);
    const decisiveFactor = buildDecisiveFactor(input, result);
    const simulatedActions = buildSimulatedActions(result, timestamp);

    const caseId = getCase(input.caseId)
      ? `${input.caseId}-demo`
      : input.caseId;

    const stored: StoredCase = {
      id: caseId,
      input,
      result,
      factChecks,
      decisiveFactor,
      simulatedActions,
      status: statusFromDecision(result.decision),
      source: "demo",
      reviewerNote: null,
      overrideDecision: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    saveCase(stored);
    appendAudit({
      at: timestamp,
      caseId: stored.id,
      event: "case_seeded",
      source: "demo",
      detail: `Seeded demo case ${stored.id} with engine decision ${result.decision} (${result.reasonCode}).`,
    });
    seeded.push(stored);
  });

  return seeded;
}
