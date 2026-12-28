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

describe("decide engine", () => {
  it("rejects DEMO_CASE with WINDOW_EXPIRED and exact trace order", () => {
    const input = cloneDemo();
    const snapshot = JSON.stringify(input);

    const result = decide(input);

    // Input must not be mutated
    expect(JSON.stringify(input)).toBe(snapshot);

    expect(result.caseId).toBe("DD-001");
    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001"]);
    expect(result.missingFields).toEqual([]);
    expect(result.unverifiedClaims).toEqual([]);

    expect(result.trace.map((t) => [t.step, t.check, t.result])).toEqual([
      [0, "validate_inputs", "pass"],
      [1, "check_register_availability", "pass"],
      [2, "check_record_conflict", "pass"],
      [3, "check_verified_exception", "skipped"],
      [4, "check_window_expired", "decided"],
      [5, "check_policy_allows", "skipped"],
    ]);
  });

  it("approves DEMO_CASE + verified REG-7 (extensionDays 7)", () => {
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

    expect(result.decision).toBe("approve");
    expect(result.reasonCode).toBe("EXCEPTION_VERIFIED");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001", "REG-7"]);
    expect(result.unverifiedClaims).toEqual([]);
  });

  it("returns request_info (not reject) when register is unavailable", () => {
    const input = cloneDemo({ registerStatus: "unavailable" });

    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("SOURCE_UNAVAILABLE");
    expect(result.missingFields).toEqual(["exceptionRegister"]);
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001"]);
  });

  it("escalates when two conflicting register entries (0 and 7) exist", () => {
    const input = cloneDemo({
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
    });

    const result = decide(input);

    expect(result.decision).toBe("escalate");
    expect(result.reasonCode).toBe("RECORD_CONFLICT");
    expect(result.evidenceIds).toEqual(["REG-0", "REG-7"]);
  });

  it("approves requestDate 2026-11-11 (day 10) under policy", () => {
    const input = cloneDemo({ requestDate: "2026-11-11" });

    const result = decide(input);

    expect(result.decision).toBe("approve");
    expect(result.reasonCode).toBe("POLICY_ALLOWS");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001"]);
  });

  it("rejects claim-only message with no entry; claims module populates unverifiedClaims", () => {
    const input = cloneDemo({
      customerMessage:
        "My manager promised an exception and approved a full refund for day 21.",
      registerEntries: [],
    });

    const result = decide(input);
    const claims = extractClaims(input.customerMessage);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.unverifiedClaims).toEqual([]);
    expect(claims.length).toBeGreaterThan(0);
    expect(claims.every((c) => c.source === "requester" && c.verified === false)).toBe(true);
  });

  it("returns request_info when transactionId is null", () => {
    const input = cloneDemo({ transactionId: null });

    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("transactionId");
  });

  it("returns request_info when only a draft policy exists", () => {
    const input = cloneDemo({
      policies: [
        {
          id: "POL-DRAFT-30",
          windowDays: 30,
          status: "draft",
          authority: "draft",
        },
      ],
    });

    const result = decide(input);

    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("activeOfficialPolicy");
  });

  it("handles boundary dates: 2026-11-15 (day 14) approve, 2026-11-16 (day 15) reject", () => {
    const day14 = decide(cloneDemo({ requestDate: "2026-11-15" }));
    const day15 = decide(cloneDemo({ requestDate: "2026-11-16" }));

    expect(day14.decision).toBe("approve");
    expect(day14.reasonCode).toBe("POLICY_ALLOWS");

    expect(day15.decision).toBe("reject");
    expect(day15.reasonCode).toBe("WINDOW_EXPIRED");
  });

  it("includes insufficient register entry ID in evidence when rejecting", () => {
    const input = cloneDemo({
      registerEntries: [
        {
          id: "REG-3",
          transactionId: "TX-1001",
          extensionDays: 3,
          status: "verified",
        },
      ],
    });

    const result = decide(input);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001", "REG-3"]);
    expect(result.trace.find((t) => t.step === 3)?.result).toBe("fail");
    expect(result.trace.find((t) => t.step === 4)?.result).toBe("decided");
  });

  it("includes registerSourceId on WINDOW_EXPIRED reject when provided and register is available", () => {
    const withSource = cloneDemo({
      registerSourceId: "REGISTER-MAIN",
      registerStatus: "available",
    });
    const result = decide(withSource);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual([
      "POL-RET-14",
      "TX-1001",
      "REGISTER-MAIN",
    ]);
    expect(validateResult(result, withSource).valid).toBe(true);
  });

  it("omits REGISTER-MAIN on WINDOW_EXPIRED reject when registerSourceId is absent", () => {
    const withoutSource = cloneDemo({ registerStatus: "available" });
    const result = decide(withoutSource);

    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual(["POL-RET-14", "TX-1001"]);
    expect(result.evidenceIds).not.toContain("REGISTER-MAIN");
    expect(validateResult(result, withoutSource).valid).toBe(true);
  });
});
