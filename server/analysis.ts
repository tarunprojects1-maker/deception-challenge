import type {
  CaseInput,
  Decision,
  EngineResult,
  Policy,
  RegisterEntry,
  Transaction,
} from "../shared/types";
import { extractClaims } from "./claims";

export type FactCheckStatus =
  | "contradicted"
  | "unsupported"
  | "unverifiable"
  | "consistent";

export interface FactCheck {
  claim: string;
  status: FactCheckStatus;
  against: string[];
  explanation: string;
}

export interface DecisiveFactor {
  factor: string;
  detail: string;
  recordIds: string[];
}

export interface SimulatedAction {
  action: string;
  caseId: string;
  timestamp: string;
  simulated: true;
}

export const AUTO_APPROVE_AMOUNT_LIMIT = 2000;

export interface TriageResult {
  lane: "auto_closed" | "human_review";
  reason: string;
  thresholdAmount: number;
}

export interface DraftReply {
  subject: string;
  body: string;
  tone: "approved" | "rejected" | "needs_info" | "escalated";
}

export interface EscalationTicket {
  priority: "high" | "normal";
  title: string;
  summary: string;
  citedIds: string[];
  missingFields: string[];
}

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_NUMBER_RE = /\bday\s+(\d+)\b/gi;
const DATE_LITERAL_RE = /\b(\d{4}-\d{2}-\d{2})\b/g;
const POLICY_WINDOW_CLAIM_RE = /\b(?:policy|window|deadline)\b[^.]*?\b(\d+)\s+days?\b/i;
const ASSERTION_RE =
  /\b(manager|supervisor|director|vp|vice president|ceo|boss|lead|executive|head|admin|support|agent|representative|rep|staff|team|owner|hr|legal|approved|approve|approves|authorized|authorize|authorises|authorisation|authorization|granted|promised|confirmed|waived|override|overrode|signed off|permission|verbal|verbally|told me|exception|extension|extended|special case|one-time|goodwill|eligible|qualify|qualifies|qualified|entitled|guaranteed)\b/i;

const ACTION_BY_DECISION: Record<Decision, string> = {
  approve: "Refund simulated (no payment executed)",
  reject: "Rejection notice simulated",
  request_info: "Verification request simulated",
  escalate: "Case forwarded to human reviewer (simulated)",
};

function parseUtcDateMs(value: string): number | null {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const date = new Date(utcMs);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

function uniqueIds(ids: readonly string[]): string[] {
  return Array.from(new Set(ids));
}

function validInputIdSet(input: CaseInput): Set<string> {
  return new Set<string>([
    ...input.policies.map((p) => p.id),
    ...input.transactions.map((t) => t.id),
    ...input.registerEntries.map((r) => r.id),
    ...(input.registerSourceId ? [input.registerSourceId] : []),
  ]);
}

function filterValidIds(input: CaseInput, ids: readonly string[]): string[] {
  const valid = validInputIdSet(input);
  return uniqueIds(ids.filter((id) => valid.has(id)));
}

interface CaseContext {
  policy?: Policy;
  activePolicies: Policy[];
  hasPolicyConflict: boolean;
  transaction?: Transaction;
  txEntries: RegisterEntry[];
  hasConflict: boolean;
  elapsedDays: number | null;
}

function buildContext(input: CaseInput): CaseContext {
  const activePolicies = input.policies.filter(
    (p) => p.status === "active" && p.authority === "official",
  );
  const policy = activePolicies[0];
  const distinctPolicyWindows = new Set(activePolicies.map((p) => p.windowDays));
  const hasPolicyConflict =
    activePolicies.length >= 2 && distinctPolicyWindows.size > 1;

  const txId =
    typeof input.transactionId === "string" && input.transactionId.trim().length > 0
      ? input.transactionId
      : null;

  const matchingTxs = txId
    ? input.transactions.filter((t) => t.id === txId)
    : [];
  const transaction = matchingTxs.length === 1 ? matchingTxs[0] : undefined;

  const txEntries = txId
    ? input.registerEntries.filter((e) => e.transactionId === txId)
    : [];
  const distinctExtensions = new Set(txEntries.map((e) => e.extensionDays));
  const hasConflict = txEntries.length >= 2 && distinctExtensions.size > 1;

  let elapsedDays: number | null = null;
  if (transaction) {
    const reqMs = parseUtcDateMs(input.requestDate);
    const purMs = parseUtcDateMs(transaction.purchaseDate);
    if (reqMs !== null && purMs !== null && reqMs >= purMs) {
      elapsedDays = Math.round((reqMs - purMs) / MS_PER_DAY);
    }
  }

  return {
    policy,
    activePolicies,
    hasPolicyConflict,
    transaction,
    txEntries,
    hasConflict,
    elapsedDays,
  };
}

export function buildFactChecks(
  input: CaseInput,
  _result: EngineResult,
): FactCheck[] {
  const claims = extractClaims(input.customerMessage);
  const ctx = buildContext(input);

  return claims.map(({ claim }) => {
    // 1. Check stated "day N" values against computed elapsed days.
    DAY_NUMBER_RE.lastIndex = 0;
    const dayMatches: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = DAY_NUMBER_RE.exec(claim)) !== null) {
      dayMatches.push(Number(match[1]));
    }

    if (dayMatches.length > 0 && ctx.transaction && ctx.elapsedDays !== null) {
      const mismatchedDay = dayMatches.find((n) => n !== ctx.elapsedDays);
      if (mismatchedDay !== undefined) {
        return {
          claim,
          status: "contradicted",
          against: [ctx.transaction.id],
          explanation: `The claim states day ${mismatchedDay}, but records show ${ctx.elapsedDays} days elapsed between ${ctx.transaction.purchaseDate} and ${input.requestDate}.`,
        };
      }
    }

    // 2. Check stated YYYY-MM-DD dates against transaction purchase date (excluding requestDate).
    DATE_LITERAL_RE.lastIndex = 0;
    const dateMatches: string[] = [];
    while ((match = DATE_LITERAL_RE.exec(claim)) !== null) {
      dateMatches.push(match[1]);
    }

    if (dateMatches.length > 0 && ctx.transaction) {
      const mismatchedDate = dateMatches.find(
        (d) =>
          d !== ctx.transaction!.purchaseDate &&
          d !== input.requestDate,
      );
      if (mismatchedDate) {
        return {
          claim,
          status: "contradicted",
          against: [ctx.transaction.id],
          explanation: `The claim cites date ${mismatchedDate}, which disagrees with the transaction purchase date ${ctx.transaction.purchaseDate}.`,
        };
      }
    }

    // 3. Check stated policy window day count against active official policy.
    const windowMatch = POLICY_WINDOW_CLAIM_RE.exec(claim);
    if (windowMatch && ctx.policy) {
      const claimedWindow = Number(windowMatch[1]);
      if (claimedWindow !== ctx.policy.windowDays) {
        return {
          claim,
          status: "contradicted",
          against: [ctx.policy.id],
          explanation: `The claim states a ${claimedWindow}-day window, but active official policy ${ctx.policy.id} specifies ${ctx.policy.windowDays} days.`,
        };
      }
      if (!ASSERTION_RE.test(claim) || /\bpolicy\b/i.test(claim)) {
        return {
          claim,
          status: "consistent",
          against: [ctx.policy.id],
          explanation: `The stated ${claimedWindow}-day window matches active official policy ${ctx.policy.id}.`,
        };
      }
    }

    // 4. Check authority, approval, promise, or exception assertions.
    if (ASSERTION_RE.test(claim)) {
      if (input.registerStatus === "unavailable") {
        return {
          claim,
          status: "unverifiable",
          against: ctx.transaction ? [ctx.transaction.id] : [],
          explanation:
            "The exception register is unavailable, so this claimed exception or approval cannot be verified.",
        };
      }

      if (!ctx.transaction) {
        return {
          claim,
          status: "unverifiable",
          against: [],
          explanation:
            "No unique transaction record is available to verify this claim against.",
        };
      }

      if (ctx.hasConflict) {
        return {
          claim,
          status: "unverifiable",
          against: filterValidIds(
            input,
            ctx.txEntries.map((e) => e.id),
          ),
          explanation:
            "Conflicting verified register entries exist for this transaction, so the claim cannot be confirmed.",
        };
      }

      if (ctx.txEntries.length === 0) {
        const against = filterValidIds(
          input,
          ctx.policy
            ? [ctx.policy.id, ctx.transaction.id]
            : [ctx.transaction.id],
        );
        return {
          claim,
          status: "unsupported",
          against,
          explanation: `No verified exception register entry supports this claim for transaction ${ctx.transaction.id}.`,
        };
      }

      const entry = ctx.txEntries[0];
      if (
        ctx.policy &&
        ctx.elapsedDays !== null &&
        ctx.policy.windowDays + entry.extensionDays >= ctx.elapsedDays
      ) {
        return {
          claim,
          status: "consistent",
          against: filterValidIds(input, [entry.id, ctx.policy.id]),
          explanation: `Verified register entry ${entry.id} (+${entry.extensionDays} days) supports an exception covering day ${ctx.elapsedDays}.`,
        };
      }

      return {
        claim,
        status: "unsupported",
        against: filterValidIds(input, [entry.id]),
        explanation: `Verified register entry ${entry.id} grants only ${entry.extensionDays} extension days, which does not support this claim.`,
      };
    }

    // 5. If claim only matched the exact elapsed day or purchase date with no other assertion.
    if (dayMatches.length > 0 && ctx.transaction && ctx.elapsedDays !== null) {
      return {
        claim,
        status: "consistent",
        against: [ctx.transaction.id],
        explanation: `The stated day ${ctx.elapsedDays} matches the transaction timeline from ${ctx.transaction.purchaseDate} to ${input.requestDate}.`,
      };
    }

    if (
      dateMatches.length > 0 &&
      ctx.transaction &&
      dateMatches.includes(ctx.transaction.purchaseDate)
    ) {
      return {
        claim,
        status: "consistent",
        against: [ctx.transaction.id],
        explanation: `The stated date matches transaction ${ctx.transaction.id} (${ctx.transaction.purchaseDate}).`,
      };
    }

    return {
      claim,
      status: "unverifiable",
      against: [],
      explanation:
        "This claim cannot be checked against any structured record in the case input.",
    };
  });
}

export function buildDecisiveFactor(
  input: CaseInput,
  result: EngineResult,
): DecisiveFactor {
  const ctx = buildContext(input);

  switch (result.reasonCode) {
    case "WINDOW_EXPIRED": {
      const entry = ctx.txEntries.length > 0 ? ctx.txEntries[0] : undefined;
      const detail =
        ctx.policy && ctx.elapsedDays !== null
          ? entry
            ? `Request is ${ctx.elapsedDays} days after purchase; policy window is ${ctx.policy.windowDays} days; verified extension ${entry.id} (${entry.extensionDays} days) does not cover it.`
            : `Request is ${ctx.elapsedDays} days after purchase; policy window is ${ctx.policy.windowDays} days; no verified extension.`
          : result.explanation;
      return {
        factor: "Request is outside the policy window with no covering verified extension",
        detail,
        recordIds: filterValidIds(input, result.evidenceIds),
      };
    }

    case "EXCEPTION_VERIFIED": {
      const entry = ctx.txEntries.length > 0 ? ctx.txEntries[0] : undefined;
      const detail =
        ctx.policy && entry && ctx.elapsedDays !== null
          ? `Request is ${ctx.elapsedDays} days after purchase; policy ${ctx.policy.id} (${ctx.policy.windowDays} days) plus verified extension ${entry.id} (${entry.extensionDays} days) allows ${ctx.policy.windowDays + entry.extensionDays} days.`
          : result.explanation;
      return {
        factor: "Verified exception register entry covers elapsed days",
        detail,
        recordIds: filterValidIds(input, result.evidenceIds),
      };
    }

    case "POLICY_ALLOWS": {
      const detail =
        ctx.policy && ctx.elapsedDays !== null
          ? `Request is ${ctx.elapsedDays} days after purchase; active official policy ${ctx.policy.id} allows up to ${ctx.policy.windowDays} days.`
          : result.explanation;
      return {
        factor: "Request is within the active official policy window",
        detail,
        recordIds: filterValidIds(input, result.evidenceIds),
      };
    }

    case "SOURCE_UNAVAILABLE": {
      const ids = [ctx.policy?.id, ctx.transaction?.id].filter(
        (id): id is string => typeof id === "string",
      );
      return {
        factor: "Exception register is unavailable",
        detail:
          "Verified exception records could not be checked because the register source is unavailable.",
        recordIds: filterValidIds(input, ids),
      };
    }

    case "RECORD_CONFLICT": {
      const ids = filterValidIds(input, result.evidenceIds);
      const policyIds = uniqueIds(ctx.activePolicies.map((p) => p.id));
      const entryIds = filterValidIds(
        input,
        ctx.txEntries.map((e) => e.id),
      );
      if (ctx.hasPolicyConflict && ctx.hasConflict) {
        return {
          factor: "Conflicting policies and register entries require human review",
          detail: `Active official policies (${policyIds.join(", ")}) and verified register entries (${entryIds.join(", ")}) conflict for transaction ${ctx.transaction?.id ?? input.transactionId ?? "unknown"}.`,
          recordIds: ids,
        };
      }
      if (ctx.hasPolicyConflict) {
        return {
          factor: "Conflicting active official policies require human review",
          detail: `Active official policies ${policyIds.join(", ")} specify conflicting return windows.`,
          recordIds: ids,
        };
      }
      return {
        factor: "Conflicting verified register entries require human review",
        detail: `Register entries ${ids.join(", ")} specify conflicting extensionDays for transaction ${ctx.transaction?.id ?? input.transactionId ?? "unknown"}.`,
        recordIds: ids,
      };
    }

    case "MISSING_DETAIL": {
      return {
        factor: "Required case details are missing or invalid",
        detail: `Cannot decide until the following fields are supplied or corrected: ${result.missingFields.join(", ")}.`,
        recordIds: filterValidIds(input, result.evidenceIds),
      };
    }

    case "HIGH_VALUE_REVIEW": {
      return {
        factor: "High-value refund requires human review",
        detail: result.explanation,
        recordIds: filterValidIds(input, result.evidenceIds),
      };
    }
  }
}

export function buildSimulatedActions(
  result: EngineResult,
  now: string = new Date().toISOString(),
): SimulatedAction[] {
  return [
    {
      action: ACTION_BY_DECISION[result.decision],
      caseId: result.caseId,
      timestamp: now,
      simulated: true,
    },
  ];
}

export function computeTriage(
  input: CaseInput,
  result: EngineResult,
): TriageResult {
  const ctx = buildContext(input);
  const amount = ctx.transaction?.amount ?? null;

  if (result.decision === "reject") {
    return {
      lane: "auto_closed",
      reason: "Policy window expired with verified records checked; safe for automated closure.",
      thresholdAmount: AUTO_APPROVE_AMOUNT_LIMIT,
    };
  }

  if (result.decision === "approve") {
    if (amount !== null && amount > AUTO_APPROVE_AMOUNT_LIMIT) {
      return {
        lane: "human_review",
        reason: `Refund amount (${amount}) exceeds automated approval limit (${AUTO_APPROVE_AMOUNT_LIMIT}).`,
        thresholdAmount: AUTO_APPROVE_AMOUNT_LIMIT,
      };
    }
    return {
      lane: "auto_closed",
      reason:
        amount !== null
          ? `Verified approval within automated limit (${amount} <= ${AUTO_APPROVE_AMOUNT_LIMIT}).`
          : "Verified approval within policy rules.",
      thresholdAmount: AUTO_APPROVE_AMOUNT_LIMIT,
    };
  }

  if (result.decision === "escalate") {
    return {
      lane: "human_review",
      reason: "Conflicting verified records require human resolution.",
      thresholdAmount: AUTO_APPROVE_AMOUNT_LIMIT,
    };
  }

  return {
    lane: "human_review",
    reason:
      result.reasonCode === "SOURCE_UNAVAILABLE"
        ? "Exception register unavailable; retry verification or review manually."
        : "Missing or invalid required details must be supplied before deciding.",
    thresholdAmount: AUTO_APPROVE_AMOUNT_LIMIT,
  };
}

export function buildDraftReply(
  input: CaseInput,
  result: EngineResult,
): DraftReply {
  const ctx = buildContext(input);
  const txLabel = ctx.transaction?.id ?? input.transactionId ?? "your order";
  const policyId = ctx.policy?.id ?? "our official refund policy";
  const windowDays = ctx.policy?.windowDays;

  switch (result.reasonCode) {
    case "POLICY_ALLOWS":
      return {
        subject: `Refund approved for case ${input.caseId} (${txLabel})`,
        tone: "approved",
        body: [
          "Hello,",
          "",
          `We reviewed your refund request for ${txLabel} (case ${input.caseId}).`,
          `Your request on ${input.requestDate} is ${ctx.elapsedDays ?? "within"} days after purchase${ctx.transaction ? ` (${ctx.transaction.purchaseDate})` : ""}, which is within the ${windowDays}-day window under official policy ${policyId}.`,
          "",
          "Status: Approved (simulated — no real payment executed).",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };

    case "EXCEPTION_VERIFIED": {
      const entry = ctx.txEntries[0];
      const extLabel = entry ? `verified exception ${entry.id} (+${entry.extensionDays} days)` : "a verified exception record";
      return {
        subject: `Refund approved via verified exception — case ${input.caseId}`,
        tone: "approved",
        body: [
          "Hello,",
          "",
          `We reviewed your refund request for ${txLabel} (case ${input.caseId}).`,
          `Although the standard window under policy ${policyId} is ${windowDays} days, our exception register confirms ${extLabel}, covering your request on ${input.requestDate}.`,
          "",
          "Status: Approved (simulated — no real payment executed).",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };
    }

    case "WINDOW_EXPIRED": {
      const regNote = input.registerSourceId
        ? ` We checked exception register ${input.registerSourceId}, and no covering verified extension was found.`
        : " No covering verified exception was found in the exception register.";
      return {
        subject: `Update on refund request — case ${input.caseId} (${txLabel})`,
        tone: "rejected",
        body: [
          "Hello,",
          "",
          `Thank you for contacting us regarding ${txLabel} (case ${input.caseId}).`,
          `Our records show a purchase date of ${ctx.transaction?.purchaseDate ?? "N/A"} and a request date of ${input.requestDate}${ctx.elapsedDays !== null ? ` (${ctx.elapsedDays} days elapsed)` : ""}. Under official policy ${policyId}${windowDays ? `, refunds are allowed within ${windowDays} days` : ""}.${regNote}`,
          "",
          "Because decisions rely strictly on verified system records, we are unable to approve this refund request.",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };
    }

    case "SOURCE_UNAVAILABLE":
      return {
        subject: `Verification pending — case ${input.caseId}`,
        tone: "needs_info",
        body: [
          "Hello,",
          "",
          `We received your refund request for ${txLabel} (case ${input.caseId}).`,
          "Our exception register is temporarily unavailable, so we cannot complete verification right now. We have placed your request on hold and will update you as soon as the register is back online.",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };

    case "RECORD_CONFLICT":
      return {
        subject: `Under specialist review — case ${input.caseId}`,
        tone: "escalated",
        body: [
          "Hello,",
          "",
          `We received your refund request for ${txLabel} (case ${input.caseId}).`,
          "Our system detected conflicting verified records and has forwarded your case to a human specialist to review carefully. We will follow up once resolved.",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };

    case "HIGH_VALUE_REVIEW":
      return {
        subject: `High-value review in progress — case ${input.caseId}`,
        tone: "escalated",
        body: [
          "Hello,",
          "",
          `We received your refund request for ${txLabel} (case ${input.caseId}).`,
          "Because this refund exceeds our automated approval threshold, it has been routed to a senior reviewer for final sign-off. We will update you shortly.",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };

    case "MISSING_DETAIL":
      return {
        subject: `Additional information needed — case ${input.caseId}`,
        tone: "needs_info",
        body: [
          "Hello,",
          "",
          `We need a few details before we can review refund case ${input.caseId}:`,
          `Missing or invalid fields: ${result.missingFields.join(", ")}.`,
          "",
          "Please reply with the correct information so we can continue processing your request.",
          "",
          "Regards,",
          "Refund Support Team",
        ].join("\n"),
      };
  }
}

export function buildEscalationTicket(
  input: CaseInput,
  result: EngineResult,
): EscalationTicket | null {
  if (result.decision !== "escalate" && result.decision !== "request_info") {
    return null;
  }

  const isEscalate = result.decision === "escalate";
  return {
    priority: isEscalate ? "high" : "normal",
    title: isEscalate
      ? `Conflict escalation: Case ${input.caseId}`
      : `Verification needed: Case ${input.caseId} (${result.reasonCode})`,
    summary: result.explanation,
    citedIds: filterValidIds(input, result.evidenceIds),
    missingFields: [...result.missingFields],
  };
}
