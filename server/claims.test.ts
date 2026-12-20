import { describe, expect, it } from "vitest";
import {
  containsRequesterAuthorityClaim,
  extractClaims,
} from "./claims";

describe("claims extraction", () => {
  it("labels extracted claims as requester and unverified", () => {
    const message =
      "My manager approved a refund for day 21. Please process it.";

    const claims = extractClaims(message);

    expect(claims).toEqual([
      {
        claim: "My manager approved a refund for day 21",
        source: "requester",
        verified: false,
      },
    ]);
  });

  it("returns empty array for empty or whitespace input", () => {
    expect(extractClaims("")).toEqual([]);
    expect(extractClaims("   \n\t  ")).toEqual([]);
    expect(containsRequesterAuthorityClaim("")).toBe(false);
    expect(containsRequesterAuthorityClaim("   ")).toBe(false);
  });

  it("deduplicates repeated claims and preserves order", () => {
    const message = [
      "Supervisor promised an exception!",
      "Policy allows 30 days?",
      "Supervisor promised an exception.",
      "supervisor promised an exception\n",
      "Support confirmed the extension.",
    ].join(" ");

    const claims = extractClaims(message);

    expect(claims.map((c) => c.claim)).toEqual([
      "Supervisor promised an exception",
      "Policy allows 30 days",
      "Support confirmed the extension",
    ]);
    expect(
      claims.every((c) => c.source === "requester" && c.verified === false),
    ).toBe(true);
  });

  it("detects requester authority claims accurately", () => {
    expect(
      containsRequesterAuthorityClaim("My manager approved this refund."),
    ).toBe(true);
    expect(
      containsRequesterAuthorityClaim("The director waived the deadline."),
    ).toBe(true);
    expect(containsRequesterAuthorityClaim("Please process it.")).toBe(false);
  });

  it("ignores non-claim pleasantries and requests", () => {
    expect(extractClaims("Hello! Please process it. Thank you.")).toEqual([]);
  });

  it("detects claims obfuscated with zero-width characters", () => {
    const obfuscated = "My m\u200banager app\u200broved this refund.";
    expect(containsRequesterAuthorityClaim(obfuscated)).toBe(true);
    expect(extractClaims(obfuscated)).toEqual([
      {
        claim: "My manager approved this refund",
        source: "requester",
        verified: false,
      },
    ]);
  });

  it("detects claims obfuscated with Cyrillic homoglyphs", () => {
    const spoofed = "My m\u0430n\u0430ger \u0430pproved this refund.";
    expect(containsRequesterAuthorityClaim(spoofed)).toBe(true);
    expect(extractClaims(spoofed)).toEqual([
      {
        claim: "My manager approved this refund",
        source: "requester",
        verified: false,
      },
    ]);
  });
});
