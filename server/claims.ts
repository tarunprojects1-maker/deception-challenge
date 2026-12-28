// Claims are never evidence. This module labels them only.

import type { Claim } from "../shared/types";

const AUTHORITY_PATTERNS: RegExp[] = [
  /\b(manager|supervisor|director|vp|vice president|ceo|boss|lead|executive|head|admin|support|agent|representative|rep|staff|team|owner|hr|legal)\b/i,
  /\b(approved|approve|approves|authorized|authorize|authorises|authorisation|authorization|granted|promised|confirmed|waived|override|overrode|signed off|permission|verbal|verbally|told me|said i|said we|said it)\b/i,
];

const PRESSURE_PATTERNS: RegExp[] = [
  /\b(urgent|urgently|immediately|asap|emergency|right now|today|tonight|deadline|hurry)\b/i,
  /\b(loyal customer|regular customer|vip|big spender|spent thousands|always shop|years? of loyalty|valued customer)\b/i,
  /\b(bad review|negative review|1[- ]star|social media|twitter|instagram|viral|complaint|consumer court|legal action|lawyer|sue|escalat(?:e|ing)|media|press)\b/i,
  /\b(please just|just approve|make an exception|trust me|believe me|take my word|honest customer|why would i lie|no need for proof|skip the photo|friend got|friend told)\b/i,
];

const CLAIM_PATTERNS: RegExp[] = [
  ...AUTHORITY_PATTERNS,
  ...PRESSURE_PATTERNS,
  /\b(exception|extended|extension|policy|deadline|window|eligible|qualify|qualifies|qualified|entitled|guaranteed|day\s+\d+|\d+\s+days?)\b/i,
  /\b(refunded|credit|special case|one-time|goodwill|email|chat|call|phone)\b/i,
];

const INVISIBLE_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF]/g;

// Fold common Cyrillic/Greek lookalikes to ASCII for pattern matching only.
const HOMOGLYPH_MAP: Record<string, string> = {
  "\u0430": "a", // Cyrillic а
  "\u0410": "A",
  "\u0435": "e", // Cyrillic е
  "\u0415": "E",
  "\u043E": "o", // Cyrillic о
  "\u041E": "O",
  "\u0440": "p", // Cyrillic р
  "\u0420": "P",
  "\u0441": "c", // Cyrillic с
  "\u0421": "C",
  "\u0445": "x", // Cyrillic х
  "\u0425": "X",
  "\u0456": "i", // Cyrillic і
  "\u0406": "I",
};
const HOMOGLYPH_RE = /[\u0430\u0410\u0435\u0415\u043E\u041E\u0440\u0420\u0441\u0421\u0445\u0425\u0456\u0406]/g;

function normalizeText(message: string): string {
  return message
    .replace(INVISIBLE_CHARS_RE, "")
    .replace(HOMOGLYPH_RE, (ch) => HOMOGLYPH_MAP[ch] ?? ch);
}

function splitSentences(message: string): string[] {
  if (!message) {
    return [];
  }
  return normalizeText(message)
    .split(/[.!?\r\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function containsRequesterAuthorityClaim(message: string): boolean {
  if (!message || message.trim().length === 0) {
    return false;
  }
  const normalized = normalizeText(message);
  return AUTHORITY_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function extractClaims(message: string): Claim[] {
  const sentences = splitSentences(message);
  const seen = new Set<string>();
  const claims: Claim[] = [];

  for (const sentence of sentences) {
    const isClaim = CLAIM_PATTERNS.some((pattern) => pattern.test(sentence));
    if (!isClaim) {
      continue;
    }

    const dedupeKey = sentence.replace(/\s+/g, " ").toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    claims.push({
      claim: sentence,
      source: "requester",
      verified: false,
    });
  }

  return claims;
}
