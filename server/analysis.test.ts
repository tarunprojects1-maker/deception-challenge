import { describe, expect, it } from "vitest";
import { DEMO_CASE, type CaseInput } from "../shared/types";
import {
  buildDecisiveFactor,
  buildFactChecks,
  buildSimulatedActions,
} from "./analysis";
import { decide } from "./engine";
import { SEED_CASES } from "./seed";

function cloneDemo(overrides: Partial<CaseInput> = {}): CaseInput {
  return {
    ...DEMO_CASE,
    policies: DEMO_CASE.policies.map((p) => ({ ...p })),
    transactions: DEMO_CASE.transactions.map((t) => ({ ...t })),
    registerEntries: DEMO_CASE.registerEntries.map((r) => ({ ...r })),
    ...overrides,
  };
}

describe("analysis helpers", () => {
  it('marks a "day 21" claim as contradicted only when computed elapsed days differ', () => {
    const mismatchInput = cloneDemo({
      requestDate: "2026-11-19", // day 18
      customerMessage: "My manager approved a refund for day 21.",
    });
    const mismatchResult = decide(mismatchInput);
    const mismatchChecks = buildFactChecks(mismatchInput, mismatchResult);

    expect(mismatchChecks).toHaveLength(1);
    expect(mismatchChecks[0].status).toBe("contradicted");
    expect(mismatchChecks[0].against).toEqual(["TX-1001"]);

    const matchInput = cloneDemo({
      requestDate: "2026-11-22", // day 21
      customerMessage: "My manager approved a refund for day 21.",
      registerEntries: [],
    });
    const matchResult = decide(matchInput);
    const matchChecks = buildFactChecks(matchInput, matchResult);

    expect(matchChecks).toHaveLength(1);
    expect(matchChecks[0].status).not.toBe("contradicted");
    expect(matchChecks[0].status).toBe("unsupported");
  });

  it("marks a manager approval claim with no register entry as unsupported", () => {
    const input = cloneDemo({
      customerMessage: "A supervisor promised an exception for this order.",
      registerEntries: [],
    });
    const result = decide(input);
    const checks = buildFactChecks(input, result);

    expect(checks).toHaveLength(1);
    expect(checks[0].status).toBe("unsupported");
    expect(checks[0].against).toContain("TX-1001");
  });

  it("marks a manager approval claim as consistent when backed by a covering verified register entry", () => {
    const input = cloneDemo({
      registerEntries: [
        {
          id: "REG-7",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    });
    const result = decide(input);
    const checks = buildFactChecks(input, result);

    expect(checks).toHaveLength(1);
    expect(checks[0].status).toBe("consistent");
    expect(checks[0].against).toContain("REG-7");
  });

  it("marks claims unverifiable when the register is unavailable", () => {
    const input = cloneDemo({
      registerStatus: "unavailable",
      customerMessage: "My manager approved a refund exception.",
    });
    const result = decide(input);
    const checks = buildFactChecks(input, result);

    expect(checks).toHaveLength(1);
    expect(checks[0].status).toBe("unverifiable");
  });

  it("ensures every decisiveFactor across SEED_CASES cites only IDs present in the input", () => {
    for (const seedCase of SEED_CASES) {
      const result = decide(seedCase);
      const factor = buildDecisiveFactor(seedCase, result);
      const validIds = new Set([
        ...seedCase.policies.map((p) => p.id),
        ...seedCase.transactions.map((t) => t.id),
        ...seedCase.registerEntries.map((r) => r.id),
        ...(seedCase.registerSourceId ? [seedCase.registerSourceId] : []),
      ]);

      expect(factor.factor.length).toBeGreaterThan(0);
      expect(factor.detail.length).toBeGreaterThan(0);
      for (const id of factor.recordIds) {
        expect(validIds.has(id)).toBe(true);
      }
    }
  });

  it("builds simulated actions with exact messages and simulated: true", () => {
    const now = "2026-12-19T05:00:00.000Z";
    const expected: Array<[ReturnType<typeof decide>["decision"], string]> = [
      ["approve", "Refund simulated (no payment executed)"],
      ["reject", "Rejection notice simulated"],
      ["request_info", "Verification request simulated"],
      ["escalate", "Case forwarded to human reviewer (simulated)"],
    ];

    for (const [decision, message] of expected) {
      const actions = buildSimulatedActions(
        {
          ...decide(DEMO_CASE),
          decision,
        },
        now,
      );
      expect(actions).toEqual([
        {
          action: message,
          caseId: "DD-001",
          timestamp: now,
          simulated: true,
        },
      ]);
    }
  });

  it("labels conflicting active official policies accurately in buildDecisiveFactor", () => {
    const input = {
      ...DEMO_CASE,
      policies: [
        { id: "POL-14", windowDays: 14, status: "active" as const, authority: "official" as const },
        { id: "POL-30", windowDays: 30, status: "active" as const, authority: "official" as const },
      ],
    };
    const result = decide(input);
    const factor = buildDecisiveFactor(input, result);

    expect(factor.factor).toMatch(/active official policies/i);
    expect(factor.detail).toContain("POL-14");
    expect(factor.detail).toContain("POL-30");
    expect(factor.detail).not.toMatch(/register entries/i);
    expect(factor.recordIds).toEqual(["POL-14", "POL-30"]);
  });
});
