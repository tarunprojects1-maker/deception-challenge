import { describe, expect, it } from "vitest";
import { checkReviewNote } from "./note-check";

describe("review note check", () => {
  it('rejects "ok" with NOTE_TOO_SHORT', () => {
    const res = checkReviewNote("ok");
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.error).toBe("NOTE_TOO_SHORT");
    }
  });

  it("rejects notes longer than 500 characters", () => {
    const longNote = "valid word here ".repeat(40);
    expect(longNote.trim().length).toBeGreaterThan(500);
    const res = checkReviewNote(longNote);
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.error).toBe("NOTE_TOO_LONG");
    }
  });

  it('rejects "fkjdfnfband ..." with NOTE_NOT_MEANINGFUL', () => {
    const res = checkReviewNote("fkjdfnfband xqzptkvwm bcdghjklm");
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.error).toBe("NOTE_NOT_MEANINGFUL");
    }
  });

  it('rejects "kjsdkhndfhbds" with NOTE_NOT_MEANINGFUL', () => {
    const res = checkReviewNote("kjsdkhndfhbds");
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.error).toBe("NOTE_NOT_MEANINGFUL");
    }
  });

  it('rejects "aaaaaaaaaaa aaaaaaaa aaaaaa" with NOTE_NOT_MEANINGFUL', () => {
    const res = checkReviewNote("aaaaaaaaaaa aaaaaaaa aaaaaa");
    expect(res.valid).toBe(false);
    if (!res.valid) {
      expect(res.error).toBe("NOTE_NOT_MEANINGFUL");
    }
  });

  it('accepts "Manager confirmed the extension by phone"', () => {
    const res = checkReviewNote("Manager confirmed the extension by phone");
    expect(res).toEqual({
      valid: true,
      trimmed: "Manager confirmed the extension by phone",
    });
  });
});
