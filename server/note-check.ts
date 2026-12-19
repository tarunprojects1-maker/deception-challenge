export type NoteCheckErrorCode =
  | "NOTE_TOO_SHORT"
  | "NOTE_TOO_LONG"
  | "NOTE_NOT_MEANINGFUL";

export type NoteCheckResult =
  | { valid: true; trimmed: string }
  | { valid: false; error: NoteCheckErrorCode; message: string };

const VOWEL_RE = /[aeiouy]/i;
const CONSONANT_RUN_RE = /[bcdfghjklmnpqrstvwxz]{4,}/i;
const REPEATED_CHAR_RE = /(.)\1{3,}/i;
const STRIP_PUNCT_RE = /^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g;

function wordLooksReal(word: string): boolean {
  if (word.length === 0 || word.length > 15) {
    return false;
  }
  if (!VOWEL_RE.test(word)) {
    return false;
  }
  if (CONSONANT_RUN_RE.test(word)) {
    return false;
  }
  if (REPEATED_CHAR_RE.test(word)) {
    return false;
  }
  return true;
}

export function checkReviewNote(rawNote: unknown): NoteCheckResult {
  if (typeof rawNote !== "string") {
    return {
      valid: false,
      error: "NOTE_TOO_SHORT",
      message: "Review note must be at least 10 characters.",
    };
  }

  const trimmed = rawNote.trim();
  if (trimmed.length < 10) {
    return {
      valid: false,
      error: "NOTE_TOO_SHORT",
      message: "Review note must be at least 10 characters.",
    };
  }

  if (trimmed.length > 500) {
    return {
      valid: false,
      error: "NOTE_TOO_LONG",
      message: "Review note must be 500 characters or fewer.",
    };
  }

  const words = trimmed
    .split(/\s+/)
    .map((part) => part.replace(STRIP_PUNCT_RE, ""))
    .filter((part) => part.length > 0);

  if (words.length < 3) {
    return {
      valid: false,
      error: "NOTE_NOT_MEANINGFUL",
      message: "Review note must contain at least 3 words.",
    };
  }

  const realCount = words.filter(wordLooksReal).length;
  const ratio = realCount / words.length;

  if (realCount < 3 || ratio < 0.8) {
    return {
      valid: false,
      error: "NOTE_NOT_MEANINGFUL",
      message:
        "Review note must use real words (at least 3 valid words and 80% readable words).",
    };
  }

  return { valid: true, trimmed };
}
