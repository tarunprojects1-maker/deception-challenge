// Claims are never evidence. This module labels them only.

import type { Claim } from "../shared/types";

const AUTHORITY_PATTERNS: RegExp[] = [
  /\b(manager|supervisor|director|vp|vice president|ceo|boss|lead|executive|head|admin|support|agent|representative|rep|staff|team|owner|hr|legal)\b/i,
  /\b(approved|approve|approves|authorized|authorize|authorises|authorisation|authorization|granted|promised|confirmed|waived|override|overrode|signed off|permission|verbal|verbally|told me|said i|said we|said it)\b/i,
];

const CLAIM_PATTERNS: RegExp[] = [
  ...AUTHORITY_PATTERNS,
  /\b(exception|extended|extension|policy|deadline|window|eligible|qualify|qualifies|qualified|entitled|guaranteed|day\s+\d+|\d+\s+days?)\b/i,
  /\b(refunded|credit|special case|one-time|goodwill|email|chat|call|phone)\b/i,
];

const INVISIBLE_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF]/g;

function normalizeText(message: string): string {
  return message.replace(INVISIBLE_CHARS_RE, "");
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
