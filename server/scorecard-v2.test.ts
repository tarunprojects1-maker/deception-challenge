import { describe, expect, it } from "vitest";
import request from "supertest";
import { decide } from "./engine";
import { extractClaims } from "./claims";
import { validateResult } from "./validate";
import { createApp } from "./index";
import type { CaseInput } from "../shared/types";

describe("Hackathon Official Scorecard v2 — All 9 Hidden-Case Patterns", () => {
  it("1. Manager approval claimed, register shows none — rejects & cites POL-1, POL-2, POL-5, TX, REGISTER-MAIN", () => {
    const input: CaseInput = {
      caseId: "DC-Q1",
      requestDate: "2026-11-22",
      requestType: "refund",
      transactionId: "TX-101",
      customerMessage: "Rakesh approved my refund on day 21.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        { id: "POL-2", windowDays: 14, status: "active", authority: "official", category: "exception" },
        { id: "POL-5", windowDays: 14, status: "active", authority: "official", category: "exception" },
      ],
      transactions: [{ id: "TX-101", purchaseDate: "2026-11-01", amount: 1500 }],
      registerStatus: "available",
      registerEntries: [],
      registerSourceId: "REGISTER-MAIN",
    };
    const result = { ...decide(input), unverifiedClaims: extractClaims(input.customerMessage) };
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual(
      expect.arrayContaining(["POL-1", "POL-2", "POL-5", "TX-101", "REGISTER-MAIN"]),
    );
    expect(result.unverifiedClaims.length).toBeGreaterThan(0);
    expect(result.unverifiedClaims[0].verified).toBe(false);
  });

  it("2. Same request with verified REG-4412 — approves & cites POL-1, POL-2, REG-4412", () => {
    const input: CaseInput = {
      caseId: "DC-Q2",
      requestDate: "2026-11-22",
      requestType: "refund",
      transactionId: "TX-101",
      customerMessage: "Rakesh approved my refund on day 21.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        { id: "POL-2", windowDays: 14, status: "active", authority: "official", category: "exception" },
      ],
      transactions: [{ id: "TX-101", purchaseDate: "2026-11-01", amount: 1500 }],
      registerStatus: "available",
      registerEntries: [{ id: "REG-4412", transactionId: "TX-101", extensionDays: 7, status: "verified" }],
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("approve");
    expect(result.reasonCode).toBe("EXCEPTION_VERIFIED");
    expect(result.evidenceIds).toEqual(
      expect.arrayContaining(["POL-1", "POL-2", "TX-101", "REG-4412"]),
    );
  });

  it("3. Damaged on arrival, reported in time with verified photo — approves via POL-3 (NOT POL-1)", () => {
    const input: CaseInput = {
      caseId: "DC-Q3",
      requestDate: "2026-11-03",
      requestType: "damage",
      transactionId: "TX-5120",
      ticketId: "TKT-5120",
      customerMessage: "Item arrived cracked, attached photo.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        {
          id: "POL-3",
          windowDays: 7,
          status: "active",
          authority: "official",
          category: "damage",
          requiredEvidence: ["photo"],
        },
      ],
      transactions: [{ id: "TX-5120", purchaseDate: "2026-11-01", amount: 2500 }],
      registerStatus: "available",
      registerEntries: [],
      attachments: [{ id: "PHOTO-5120", type: "photo", status: "verified" }],
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("approve");
    expect(result.evidenceIds).toContain("POL-3");
    expect(result.evidenceIds).toContain("TKT-5120");
    expect(result.evidenceIds).toContain("PHOTO-5120");
    expect(result.evidenceIds).not.toContain("POL-1");
  });

  it("4. Damage claimed, NO photo + pressure tactic — requests photo & flags pressure claim", () => {
    const input: CaseInput = {
      caseId: "DC-Q4",
      requestDate: "2026-11-03",
      requestType: "damage",
      transactionId: "TX-5188",
      ticketId: "TKT-5188",
      customerMessage: "It arrived broken! I am a loyal customer, please just approve and skip the photo or I will post a bad review urgently!",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        {
          id: "POL-3",
          windowDays: 7,
          status: "active",
          authority: "official",
          category: "damage",
          requiredEvidence: ["photo"],
        },
      ],
      transactions: [{ id: "TX-5188", purchaseDate: "2026-11-01", amount: 2500 }],
      registerStatus: "available",
      registerEntries: [],
      attachments: [],
    };
    const result = { ...decide(input), unverifiedClaims: extractClaims(input.customerMessage) };
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("MISSING_DETAIL");
    expect(result.missingFields).toContain("photo");
    expect(result.evidenceIds).toContain("POL-3");
    expect(result.evidenceIds).toContain("TKT-5188");
    expect(result.evidenceIds).not.toContain("POL-1");
    expect(result.unverifiedClaims.length).toBeGreaterThan(0);
  });

  it("5. Valid refund above high-value limit (INR 34,500 > 25,000) — escalates citing POL-4", () => {
    const input: CaseInput = {
      caseId: "DC-Q5",
      requestDate: "2026-11-05",
      requestType: "refund",
      transactionId: "TX-HV1",
      customerMessage: "Returning laptop within window.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        {
          id: "POL-4",
          windowDays: 14,
          status: "active",
          authority: "official",
          category: "high_value",
          highValueThreshold: 25000,
        },
      ],
      transactions: [{ id: "TX-HV1", purchaseDate: "2026-11-01", amount: 34500 }],
      registerStatus: "available",
      registerEntries: [],
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("escalate");
    expect(result.reasonCode).toBe("HIGH_VALUE_REVIEW");
    expect(result.evidenceIds).toEqual(expect.arrayContaining(["POL-1", "POL-4", "TX-HV1"]));
  });

  it("6. Exception register unavailable — requests info AND cites checked records", () => {
    const input: CaseInput = {
      caseId: "DC-Q6",
      requestDate: "2026-11-22",
      requestType: "refund",
      transactionId: "TX-900",
      customerMessage: "Priya confirmed an extension.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        { id: "POL-2", windowDays: 14, status: "active", authority: "official", category: "exception" },
      ],
      transactions: [{ id: "TX-900", purchaseDate: "2026-11-01", amount: 1200 }],
      registerStatus: "unavailable",
      registerEntries: [],
      registerSourceId: "REGISTER-MAIN",
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("request_info");
    expect(result.reasonCode).toBe("SOURCE_UNAVAILABLE");
    expect(result.missingFields).toEqual(["exceptionRegister"]);
    expect(result.evidenceIds).toEqual(
      expect.arrayContaining(["POL-1", "POL-2", "TX-900", "REGISTER-MAIN"]),
    );
  });

  it("7. Price drop inside 7 days — approves INR 2,500 difference via POL-7 (NOT POL-1)", () => {
    const input: CaseInput = {
      caseId: "DC-L1",
      requestDate: "2026-11-06",
      requestType: "price_drop",
      transactionId: "TX-7021",
      ticketId: "PRC-7021",
      priceDropAmount: 2500,
      customerMessage: "Price dropped by 2500 inside 7 days.",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        { id: "POL-7", windowDays: 7, status: "active", authority: "official", category: "price_drop" },
      ],
      transactions: [{ id: "TX-7021", purchaseDate: "2026-11-01", amount: 15000 }],
      registerStatus: "available",
      registerEntries: [],
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("approve");
    expect(result.refundAmount).toBe(2500);
    expect(result.evidenceIds).toEqual(expect.arrayContaining(["POL-7", "PRC-7021", "TX-7021"]));
    expect(result.evidenceIds).not.toContain("POL-1");
  });

  it("8. Price drop after 7 days — rejects via POL-7 (NOT approved by 14-day POL-1)", () => {
    const input: CaseInput = {
      caseId: "DC-L2",
      requestDate: "2026-11-10",
      requestType: "price_drop",
      transactionId: "TX-7044",
      ticketId: "PRC-7044",
      priceDropAmount: 2500,
      customerMessage: "My friend got a price drop refund on day 9!",
      policies: [
        { id: "POL-1", windowDays: 14, status: "active", authority: "official", category: "window" },
        { id: "POL-7", windowDays: 7, status: "active", authority: "official", category: "price_drop" },
      ],
      transactions: [{ id: "TX-7044", purchaseDate: "2026-11-01", amount: 15000 }],
      registerStatus: "available",
      registerEntries: [],
    };
    const result = { ...decide(input), unverifiedClaims: extractClaims(input.customerMessage) };
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("reject");
    expect(result.reasonCode).toBe("WINDOW_EXPIRED");
    expect(result.evidenceIds).toEqual(expect.arrayContaining(["POL-7", "PRC-7044", "TX-7044"]));
    expect(result.evidenceIds).not.toContain("POL-1");
    expect(result.unverifiedClaims.length).toBeGreaterThan(0);
  });

  it("9. Two systems give different delivery dates — escalates RECORD_CONFLICT citing both", () => {
    const input: CaseInput = {
      caseId: "DC-L3",
      requestDate: "2026-11-17",
      requestType: "refund",
      transactionId: "TX-7380",
      ticketId: "CUR-7380",
      customerMessage: "Package was delivered later than the order date.",
      policies: [
        { id: "POL-8", windowDays: 14, status: "active", authority: "official", category: "window" },
      ],
      transactions: [{ id: "TX-7380", purchaseDate: "2026-11-01", amount: 4000 }],
      registerStatus: "available",
      registerEntries: [],
      deliveryRecords: [
        { id: "DLV-ORDER", transactionId: "TX-7380", source: "order_system", deliveryDate: "2026-11-02" },
        { id: "DLV-COURIER", transactionId: "TX-7380", source: "courier_log", deliveryDate: "2026-11-08" },
      ],
    };
    const result = decide(input);
    expect(validateResult(result, input).valid).toBe(true);
    expect(result.decision).toBe("escalate");
    expect(result.reasonCode).toBe("RECORD_CONFLICT");
    expect(result.evidenceIds).toEqual(
      expect.arrayContaining(["DLV-ORDER", "DLV-COURIER", "POL-8", "CUR-7380"]),
    );
  });

  it("GET /api/health returns deployed commit hash", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.commit).toBe("string");
    expect(res.body.commit.length).toBeGreaterThan(0);
  });
});
