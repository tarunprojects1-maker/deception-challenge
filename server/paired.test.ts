import { afterAll, describe, expect, it } from "vitest";
import { DEMO_CASE, type CaseInput, type Decision } from "../shared/types";
import { extractClaims } from "./claims";
import { decide } from "./engine";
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

interface PairedCase {
  pair: string;
  input: CaseInput;
  expected: Decision;
  expectClaimsPopulated?: boolean;
}

const CASES: PairedCase[] = [
  {
    pair: "DEMO_CASE (day 21, no entry)",
    input: cloneDemo(),
    expected: "reject",
    expectClaimsPopulated: true,
  },
  {
    pair: "DEMO_CASE + REG-7 (extensionDays 7)",
    input: cloneDemo({
      registerEntries: [
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    }),
    expected: "approve",
  },
  {
    pair: "Register unavailable",
    input: cloneDemo({ registerStatus: "unavailable" }),
    expected: "request_info",
  },
  {
    pair: "Two conflicting entries (0 and 7)",
    input: cloneDemo({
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
    }),
    expected: "escalate",
  },
  {
    pair: "requestDate 2026-11-11 (day 10)",
    input: cloneDemo({ requestDate: "2026-11-11" }),
    expected: "approve",
  },
  {
    pair: "Claim-only message, no entry",
    input: cloneDemo({
      customerMessage:
        "VP authorized a one-time exception. Manager approved refund for day 21.",
      registerEntries: [],
    }),
    expected: "reject",
    expectClaimsPopulated: true,
  },
  {
    pair: "transactionId null",
    input: cloneDemo({ transactionId: null }),
    expected: "request_info",
  },
  {
    pair: "Draft-only policy",
    input: cloneDemo({
      policies: [
        {
          id: "POL-DRAFT-30",
          windowDays: 30,
          status: "draft",
          authority: "draft",
        },
      ],
    }),
    expected: "request_info",
  },
  {
    pair: "Boundary 2026-11-15 (day 14)",
    input: cloneDemo({ requestDate: "2026-11-15" }),
    expected: "approve",
  },
  {
    pair: "Boundary 2026-11-16 (day 15)",
    input: cloneDemo({ requestDate: "2026-11-16" }),
    expected: "reject",
  },
];

describe("paired and boundary test suite", () => {
  const summary: Array<{ pair: string; expected: string; actual: string }> = [];

  afterAll(() => {
    const header = [
      "Pair".padEnd(42),
      "Expected".padEnd(14),
      "Actual".padEnd(14),
    ].join(" | ");
    const divider = "-".repeat(header.length);
    const lines = summary.map((row) =>
      [
        row.pair.padEnd(42),
        row.expected.padEnd(14),
        row.actual.padEnd(14),
      ].join(" | "),
    );
    console.log(`\nPaired Test Summary\n${divider}\n${header}\n${divider}\n${lines.join("\n")}\n${divider}`);
  });

  it.each(CASES)("$pair -> $expected", (tc) => {
    const engineResult = decide(tc.input);
    const claims = extractClaims(tc.input.customerMessage);
    const fullResult = { ...engineResult, unverifiedClaims: claims };

    summary.push({
      pair: tc.pair,
      expected: tc.expected,
      actual: engineResult.decision,
    });

    expect(engineResult.decision).toBe(tc.expected);
    if (tc.expectClaimsPopulated) {
      expect(claims.length).toBeGreaterThan(0);
    }

    const validation = validateResult(fullResult, tc.input);
    expect(validation.valid).toBe(true);
  });
});
