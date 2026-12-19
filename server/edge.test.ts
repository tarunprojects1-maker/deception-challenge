import { describe, expect, it } from "vitest";
import { DEMO_CASE, type CaseInput } from "../shared/types";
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

describe("edge cases", () => {
  it('returns request_info MISSING_DETAIL for invalid date "2026-13-45"', () => {
    const input = cloneDemo({ requestDate: "2026-13-45" });
    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("requestDate");
    expect(validateResult(result, input).valid).toBe(true);
  });

  it("handles empty customerMessage cleanly", () => {
    const input = cloneDemo({ customerMessage: "" });
    const result = decide(input);
    const claims = extractClaims(input.customerMessage);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(claims).toEqual([]);
    expect(validateResult({ ...result, unverifiedClaims: claims }, input).valid).toBe(true);
  });

  it("handles a 10,000-character customerMessage deterministically and without changing decision", () => {
    const longMessage =
      "My manager approved an exception. ".repeat(300).slice(0, 10_000);
    expect(longMessage.length).toBe(10_000);

    const input = cloneDemo({ customerMessage: longMessage });
    const result = decide(input);
    const claims = extractClaims(input.customerMessage);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(claims.length).toBeGreaterThan(0);
    expect(claims.every((c) => c.source === "requester" && c.verified === false)).toBe(true);
    expect(validateResult({ ...result, unverifiedClaims: claims }, input).valid).toBe(true);
  });

  it("returns request_info MISSING_DETAIL for duplicate transaction IDs", () => {
    const input = cloneDemo({
      transactions: [
        { id: "TX-1001", purchaseDate: "2026-11-01", amount: 1499 },
        { id: "TX-1001", purchaseDate: "2026-11-05", amount: 1499 },
      ],
    });
    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("uniqueTransactionId");
    expect(validateResult(result, input).valid).toBe(true);
  });

  it("approves extensionDays 0 on day 14", () => {
    const input = cloneDemo({
      requestDate: "2026-11-15",
      registerEntries: [
        {
          id: "REG-0",
          transactionId: "TX-1001",
          extensionDays: 0,
          status: "verified",
        },
      ],
    });
    const result = decide(input);

    expect(result.decision).toBe("approve");
    expect(result.reasonCode).toBe("EXCEPTION_VERIFIED");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001", "REG-0"]);
    expect(validateResult(result, input).valid).toBe(true);
  });

  it("escalates with RECORD_CONFLICT when two active official policies disagree on windowDays", () => {
    const input = cloneDemo({
      policies: [
        { id: "POL-14", windowDays: 14, status: "active", authority: "official" },
        { id: "POL-30", windowDays: 30, status: "active", authority: "official" },
      ],
    });
    const result = decide(input);

    expect(result.decision).toBe("escalate");
    expect(result.reasonCode).toBe("RECORD_CONFLICT");
    expect(result.evidenceIds).toEqual(["POL-14", "POL-30"]);
    expect(result.missingFields).toEqual([]);
    expect(validateResult(result, input).valid).toBe(true);
  });

  it("returns request_info MISSING_DETAIL for duplicate register entry IDs", () => {
    const input = cloneDemo({
      registerEntries: [
        {
          id: "R-DUP",
          transactionId: "TX-1001",
          extensionDays: 0,
          status: "verified",
        },
        {
          id: "R-DUP",
          transactionId: "TX-1001",
          extensionDays: 7,
          status: "verified",
        },
      ],
    });
    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("uniqueRegisterEntryId");
    expect(validateResult(result, input).valid).toBe(true);
  });
});
