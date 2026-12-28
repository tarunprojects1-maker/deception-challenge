import type {
  CaseInput,
  Decision,
  EngineResult,
  Policy,
  ReasonCode,
  TraceStep,
  Transaction,
} from "../shared/types";

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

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

function findDuplicateIds(items: readonly { id: string }[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  }
  const duplicates: string[] = [];
  for (const [id, count] of counts) {
    if (count > 1) {
      duplicates.push(id);
    }
  }
  return duplicates;
}

function buildResult(params: {
  caseId: string;
  decision: Decision;
  reasonCode: ReasonCode;
  evidenceIds: string[];
  missingFields: string[];
  explanation: string;
  trace: TraceStep[];
  refundAmount?: number;
}): EngineResult {
  return {
    caseId: params.caseId,
    decision: params.decision,
    reasonCode: params.reasonCode,
    evidenceIds: uniqueIds(params.evidenceIds),
    missingFields: uniqueIds(params.missingFields),
    unverifiedClaims: [],
    explanation: params.explanation,
    trace: params.trace,
    ...(params.refundAmount !== undefined
      ? { refundAmount: params.refundAmount }
      : {}),
  };
}

function addSkippedSteps(trace: TraceStep[], fromStep: number, decidedAt: number): void {
  const checks = [
    "validate_inputs",
    "check_register_availability",
    "check_record_conflict",
    "check_verified_exception",
    "check_window_expired",
    "check_policy_allows",
  ];
  for (let step = fromStep; step < checks.length; step++) {
    trace.push({
      step,
      check: checks[step],
      result: "skipped",
      detail: `Skipped because decision was reached at step ${decidedAt}.`,
    });
  }
}

export function decide(input: CaseInput): EngineResult {
  const trace: TraceStep[] = [];
  const missingFields: string[] = [];

  // Step 0: Validate dates, transaction ID, duplicate IDs, and active official policy.
  const requestDateMs = parseUtcDateMs(input.requestDate);
  if (requestDateMs === null) {
    missingFields.push("requestDate");
  }

  const duplicateTxIds = findDuplicateIds(input.transactions);
  if (duplicateTxIds.length > 0) {
    missingFields.push("uniqueTransactionId");
  }

  const duplicateEntryIds = findDuplicateIds(input.registerEntries);
  if (duplicateEntryIds.length > 0) {
    missingFields.push("uniqueRegisterEntryId");
  }

  const txId =
    typeof input.transactionId === "string" && input.transactionId.trim().length > 0
      ? input.transactionId
      : null;

  let transaction: Transaction | undefined;
  if (txId === null) {
    missingFields.push("transactionId");
  } else if (!duplicateTxIds.includes(txId)) {
    transaction = input.transactions.find((t) => t.id === txId);
    if (!transaction) {
      missingFields.push("transaction");
    }
  }

  let purchaseDateMs: number | null = null;
  let elapsedDays: number | null = null;
  if (transaction) {
    purchaseDateMs = parseUtcDateMs(transaction.purchaseDate);
    if (purchaseDateMs === null) {
      missingFields.push("purchaseDate");
    } else if (requestDateMs !== null) {
      elapsedDays = Math.round((requestDateMs - purchaseDateMs) / MS_PER_DAY);
      if (elapsedDays < 0) {
        missingFields.push("requestDate");
      }
    }
  }

  const allActiveOfficial: Policy[] = input.policies.filter(
    (p) => p.status === "active" && p.authority === "official",
  );
  const windowPolicies: Policy[] = allActiveOfficial.filter(
    (p) => !p.category || p.category === "window",
  );
  const damagePolicies: Policy[] = allActiveOfficial.filter(
    (p) => p.category === "damage",
  );
  const priceDropPolicies: Policy[] = allActiveOfficial.filter(
    (p) => p.category === "price_drop",
  );
  const exceptionPolicies: Policy[] = allActiveOfficial.filter(
    (p) => p.category === "exception",
  );
  const highValuePolicies: Policy[] = allActiveOfficial.filter(
    (p) => p.category === "high_value" || p.highValueThreshold !== undefined,
  );
  const activeHighValuePolicy: Policy | undefined = highValuePolicies
    .filter((p) => p.highValueThreshold !== undefined)
    .sort((a, b) => (a.highValueThreshold ?? 0) - (b.highValueThreshold ?? 0))[0];

  const requestType = input.requestType ?? "refund";
  const activePolicies: Policy[] =
    requestType === "damage"
      ? damagePolicies
      : requestType === "price_drop"
        ? priceDropPolicies
        : windowPolicies;
  const activePolicy: Policy | undefined = activePolicies[0];
  const distinctPolicyWindows = new Set(activePolicies.map((p) => p.windowDays));
  const hasConflictingPolicies =
    activePolicies.length >= 2 && distinctPolicyWindows.size > 1;
  const conflictingPolicyIds = hasConflictingPolicies
    ? uniqueIds(activePolicies.map((p) => p.id))
    : [];

  // Optional delivery records check: validate dates and detect cross-system conflicts.
  const txDeliveryRecords = (input.deliveryRecords ?? []).filter(
    (d) => transaction && d.transactionId === transaction.id,
  );
  const invalidDeliveryDates = txDeliveryRecords.filter(
    (d) => parseUtcDateMs(d.deliveryDate) === null,
  );
  if (invalidDeliveryDates.length > 0) {
    missingFields.push("deliveryDate");
  }
  const distinctDeliveryDates = new Set(
    txDeliveryRecords
      .filter((d) => parseUtcDateMs(d.deliveryDate) !== null)
      .map((d) => d.deliveryDate),
  );
  const hasDeliveryConflict =
    txDeliveryRecords.length >= 2 && distinctDeliveryDates.size > 1;

  // If a single consistent delivery date exists for damage/price_drop, measure elapsed days from it.
  if (
    transaction &&
    requestDateMs !== null &&
    !hasDeliveryConflict &&
    distinctDeliveryDates.size === 1 &&
    (requestType === "damage" || requestType === "price_drop")
  ) {
    const singleDeliveryDate = Array.from(distinctDeliveryDates)[0];
    const deliveryMs = parseUtcDateMs(singleDeliveryDate);
    if (deliveryMs !== null) {
      elapsedDays = Math.round((requestDateMs - deliveryMs) / MS_PER_DAY);
      if (elapsedDays < 0) {
        missingFields.push("requestDate");
      }
    }
  }

  const exceptionPolicyIds = exceptionPolicies.map((p) => p.id);
  const ticketIds = input.ticketId ? [input.ticketId] : [];

  if (!activePolicy) {
    missingFields.push("activeOfficialPolicy");
  } else if (hasConflictingPolicies && conflictingPolicyIds.length < 2) {
    missingFields.push("uniquePolicyId");
  }

  if (
    missingFields.length > 0 ||
    !transaction ||
    !activePolicy ||
    elapsedDays === null
  ) {
    const reasons: string[] = [];
    if (duplicateTxIds.length > 0) {
      reasons.push(`duplicate transaction IDs: ${duplicateTxIds.join(", ")}`);
    }
    if (duplicateEntryIds.length > 0) {
      reasons.push(`duplicate register entry IDs: ${duplicateEntryIds.join(", ")}`);
    }
    if (hasConflictingPolicies && conflictingPolicyIds.length < 2) {
      reasons.push(
        `conflicting active official policies share duplicate ID: ${conflictingPolicyIds.join(", ")}`,
      );
    }
    const detail =
      reasons.length > 0
        ? `Invalid or missing required details (${uniqueIds(missingFields).join(", ")}); ${reasons.join("; ")}.`
        : `Invalid or missing required details: ${uniqueIds(missingFields).join(", ")}.`;

    trace.push({
      step: 0,
      check: "validate_inputs",
      result: "decided",
      detail,
    });
    addSkippedSteps(trace, 1, 0);

    return buildResult({
      caseId: input.caseId,
      decision: "request_info",
      reasonCode: "MISSING_DETAIL",
      evidenceIds: [],
      missingFields,
      explanation: `Cannot decide refund request because required details are missing or invalid: ${uniqueIds(missingFields).join(", ")}.`,
      trace,
    });
  }

  trace.push({
    step: 0,
    check: "validate_inputs",
    result: "pass",
    detail: hasConflictingPolicies
      ? `Validated dates (elapsed ${elapsedDays} days), transaction ${transaction.id}, and ${activePolicies.length} active official policies (${conflictingPolicyIds.join(", ")}).`
      : `Validated dates (elapsed ${elapsedDays} days), transaction ${transaction.id}, and active official policy ${activePolicy.id}.`,
  });

  // Step 1: Exception register unavailable (cite all checked records).
  if (input.registerStatus === "unavailable") {
    const checkedIds = uniqueIds([
      activePolicy.id,
      ...exceptionPolicyIds,
      transaction.id,
      ...ticketIds,
      ...(input.registerSourceId ? [input.registerSourceId] : []),
    ]);
    trace.push({
      step: 1,
      check: "check_register_availability",
      result: "decided",
      detail: "Exception register is unavailable.",
    });
    addSkippedSteps(trace, 2, 1);

    return buildResult({
      caseId: input.caseId,
      decision: "request_info",
      reasonCode: "SOURCE_UNAVAILABLE",
      evidenceIds: checkedIds,
      missingFields: ["exceptionRegister"],
      explanation:
        "Cannot decide refund request because the verified exception register is unavailable.",
      trace,
    });
  }

  trace.push({
    step: 1,
    check: "check_register_availability",
    result: "pass",
    detail: "Exception register is available.",
  });

  // Step 2a: Cross-system delivery date conflict.
  if (hasDeliveryConflict) {
    const deliveryIds = uniqueIds(txDeliveryRecords.map((d) => d.id));
    const conflictEvidence = uniqueIds([
      ...deliveryIds,
      activePolicy.id,
      ...ticketIds,
    ]);
    trace.push({
      step: 2,
      check: "check_record_conflict",
      result: "decided",
      detail: `Found conflicting delivery dates for ${transaction.id}: ${txDeliveryRecords.map((d) => `${d.source}=${d.deliveryDate}`).join(", ")}.`,
    });
    addSkippedSteps(trace, 3, 2);

    return buildResult({
      caseId: input.caseId,
      decision: "escalate",
      reasonCode: "RECORD_CONFLICT",
      evidenceIds: conflictEvidence,
      missingFields: [],
      explanation: `Escalated due to conflicting delivery dates across verified records (${deliveryIds.join(", ")}) for transaction ${transaction.id}.`,
      trace,
    });
  }

  // Step 2: Conflicting active official policies or conflicting register entries.
  const txEntries = input.registerEntries.filter(
    (entry) => entry.transactionId === transaction.id,
  );
  const distinctExtensions = new Set(txEntries.map((entry) => entry.extensionDays));
  const hasConflictingEntries =
    txEntries.length >= 2 && distinctExtensions.size > 1;

  if (hasConflictingPolicies && hasConflictingEntries) {
    const conflictingEntryIds = uniqueIds(txEntries.map((entry) => entry.id));
    const allConflictIds = uniqueIds([
      ...conflictingPolicyIds,
      ...conflictingEntryIds,
    ]);
    trace.push({
      step: 2,
      check: "check_record_conflict",
      result: "decided",
      detail: `Found conflicting active official policies (${conflictingPolicyIds.join(", ")}) and conflicting register entries for ${transaction.id} (${conflictingEntryIds.join(", ")}).`,
    });
    addSkippedSteps(trace, 3, 2);

    return buildResult({
      caseId: input.caseId,
      decision: "escalate",
      reasonCode: "RECORD_CONFLICT",
      evidenceIds: allConflictIds,
      missingFields: [],
      explanation: `Escalated due to conflicting active official policies (${conflictingPolicyIds.join(", ")}) and conflicting verified register entries (${conflictingEntryIds.join(", ")}) for transaction ${transaction.id}.`,
      trace,
    });
  }

  if (hasConflictingPolicies) {
    trace.push({
      step: 2,
      check: "check_record_conflict",
      result: "decided",
      detail: `Found ${conflictingPolicyIds.length} conflicting active official policies: ${conflictingPolicyIds.join(", ")}.`,
    });
    addSkippedSteps(trace, 3, 2);

    return buildResult({
      caseId: input.caseId,
      decision: "escalate",
      reasonCode: "RECORD_CONFLICT",
      evidenceIds: conflictingPolicyIds,
      missingFields: [],
      explanation: `Escalated due to conflicting active official policies (${conflictingPolicyIds.join(", ")}) with different return windows.`,
      trace,
    });
  }

  if (hasConflictingEntries) {
    const conflictingIds = uniqueIds(txEntries.map((entry) => entry.id));
    trace.push({
      step: 2,
      check: "check_record_conflict",
      result: "decided",
      detail: `Found ${conflictingIds.length} conflicting register entries for ${transaction.id}: ${conflictingIds.join(", ")}.`,
    });
    addSkippedSteps(trace, 3, 2);

    return buildResult({
      caseId: input.caseId,
      decision: "escalate",
      reasonCode: "RECORD_CONFLICT",
      evidenceIds: conflictingIds,
      missingFields: [],
      explanation: `Escalated due to conflicting verified register entries (${conflictingIds.join(", ")}) for transaction ${transaction.id}.`,
      trace,
    });
  }

  trace.push({
    step: 2,
    check: "check_record_conflict",
    result: "pass",
    detail:
      txEntries.length === 0
        ? `No register entries found for ${transaction.id}.`
        : `No conflicting extensionDays among ${txEntries.length} register entry(ies) for ${transaction.id}.`,
  });

  // Helper: enforce high-value review threshold before finalizing any approval.
  function maybeEscalateHighValue(
    baseEvidenceIds: string[],
    refundAmount: number,
    baseExplanation: string,
  ): EngineResult {
    const threshold = activeHighValuePolicy?.highValueThreshold;
    if (activeHighValuePolicy && threshold !== undefined && refundAmount > threshold) {
      trace.push({
        step: 5,
        check: "check_high_value_threshold",
        result: "decided",
        detail: `Refund amount ${refundAmount} exceeds high-value limit ${threshold} (${activeHighValuePolicy.id}).`,
      });
      return buildResult({
        caseId: input.caseId,
        decision: "escalate",
        reasonCode: "HIGH_VALUE_REVIEW",
        evidenceIds: uniqueIds([...baseEvidenceIds, activeHighValuePolicy.id]),
        missingFields: [],
        explanation: `Escalated for high-value human review under ${activeHighValuePolicy.id}: refund amount ${refundAmount} exceeds threshold ${threshold}.`,
        trace,
        refundAmount,
      });
    }
    return buildResult({
      caseId: input.caseId,
      decision: "approve",
      reasonCode:
        baseEvidenceIds.some((id) => txEntries.some((e) => e.id === id))
          ? "EXCEPTION_VERIFIED"
          : "POLICY_ALLOWS",
      evidenceIds: uniqueIds(baseEvidenceIds),
      missingFields: [],
      explanation: baseExplanation,
      trace,
      ...(requestType === "price_drop" ? { refundAmount } : {}),
    });
  }

  // Step 2b: Damage policy routing (checks required evidence such as photo).
  if (requestType === "damage") {
    const required = activePolicy.requiredEvidence ?? [];
    const verifiedAttachments = (input.attachments ?? []).filter(
      (a) => a.status === "verified",
    );
    const missingEvidence = required.filter(
      (reqType) => !verifiedAttachments.some((a) => a.type === reqType),
    );
    if (missingEvidence.length > 0) {
      const evidenceIds = uniqueIds([activePolicy.id, transaction.id, ...ticketIds]);
      trace.push({
        step: 3,
        check: "check_required_evidence",
        result: "decided",
        detail: `Missing required verified evidence for ${activePolicy.id}: ${missingEvidence.join(", ")}.`,
      });
      addSkippedSteps(trace, 4, 3);
      return buildResult({
        caseId: input.caseId,
        decision: "request_info",
        reasonCode: "MISSING_DETAIL",
        evidenceIds,
        missingFields: missingEvidence,
        explanation: `Cannot approve damage claim under ${activePolicy.id}: missing required evidence (${missingEvidence.join(", ")}).`,
        trace,
      });
    }
    const attIds = verifiedAttachments.map((a) => a.id);
    if (elapsedDays > activePolicy.windowDays) {
      trace.push({
        step: 4,
        check: "check_window_expired",
        result: "decided",
        detail: `Elapsed ${elapsedDays} days exceeds damage policy ${activePolicy.id} window of ${activePolicy.windowDays} days.`,
      });
      addSkippedSteps(trace, 5, 4);
      return buildResult({
        caseId: input.caseId,
        decision: "reject",
        reasonCode: "WINDOW_EXPIRED",
        evidenceIds: uniqueIds([activePolicy.id, transaction.id, ...ticketIds, ...attIds]),
        missingFields: [],
        explanation: `Rejected damage claim: ${elapsedDays} days elapsed exceeds the ${activePolicy.windowDays}-day limit under ${activePolicy.id}.`,
        trace,
      });
    }
    trace.push({
      step: 5,
      check: "check_policy_allows",
      result: "decided",
      detail: `Verified damage claim within ${activePolicy.windowDays}-day window under ${activePolicy.id}.`,
    });
    return maybeEscalateHighValue(
      [activePolicy.id, transaction.id, ...ticketIds, ...attIds],
      transaction.amount,
      `Approved damage claim under ${activePolicy.id} with verified evidence (${attIds.join(", ") || "none required"}).`,
    );
  }

  // Step 2c: Price-drop policy routing (strictly uses price_drop window, never POL-1).
  if (requestType === "price_drop") {
    const refundAmount = input.priceDropAmount ?? transaction.amount;
    if (elapsedDays > activePolicy.windowDays) {
      trace.push({
        step: 4,
        check: "check_window_expired",
        result: "decided",
        detail: `Elapsed ${elapsedDays} days exceeds price-drop policy ${activePolicy.id} window of ${activePolicy.windowDays} days.`,
      });
      addSkippedSteps(trace, 5, 4);
      return buildResult({
        caseId: input.caseId,
        decision: "reject",
        reasonCode: "WINDOW_EXPIRED",
        evidenceIds: uniqueIds([activePolicy.id, transaction.id, ...ticketIds]),
        missingFields: [],
        explanation: `Rejected price-drop request: ${elapsedDays} days elapsed exceeds the ${activePolicy.windowDays}-day window under ${activePolicy.id}.`,
        trace,
      });
    }
    trace.push({
      step: 5,
      check: "check_policy_allows",
      result: "decided",
      detail: `Price-drop request within ${activePolicy.windowDays}-day window under ${activePolicy.id} (difference ${refundAmount}).`,
    });
    return maybeEscalateHighValue(
      [activePolicy.id, transaction.id, ...ticketIds],
      refundAmount,
      `Approved price-drop difference of ${refundAmount} under ${activePolicy.id} (${elapsedDays} days elapsed, within ${activePolicy.windowDays}-day window).`,
    );
  }

  // Step 3: One register entry (or agreeing entries) covering elapsedDays.
  const entry = txEntries.length > 0 ? txEntries[0] : undefined;
  if (entry) {
    const allowedDays = activePolicy.windowDays + entry.extensionDays;
    if (allowedDays >= elapsedDays) {
      trace.push({
        step: 3,
        check: "check_verified_exception",
        result: "decided",
        detail: `Verified entry ${entry.id} extends window from ${activePolicy.windowDays} to ${allowedDays} days, covering elapsed ${elapsedDays} days.`,
      });
      addSkippedSteps(trace, 4, 3);

      return maybeEscalateHighValue(
        [activePolicy.id, ...exceptionPolicyIds, transaction.id, entry.id, ...ticketIds],
        transaction.amount,
        `Approved via verified exception ${entry.id}: policy ${activePolicy.id} (${activePolicy.windowDays} days) plus ${entry.extensionDays}-day extension covers ${elapsedDays} elapsed days.`,
      );
    }

    trace.push({
      step: 3,
      check: "check_verified_exception",
      result: "fail",
      detail: `Verified entry ${entry.id} extends window to ${allowedDays} days, which does not cover elapsed ${elapsedDays} days.`,
    });
  } else {
    trace.push({
      step: 3,
      check: "check_verified_exception",
      result: "skipped",
      detail: `No verified register entry exists for ${transaction.id}.`,
    });
  }

  // Step 4: elapsedDays > windowDays with no covering entry.
  if (elapsedDays > activePolicy.windowDays) {
    const evidenceIds = [activePolicy.id, ...exceptionPolicyIds, transaction.id, ...ticketIds];
    if (entry) {
      evidenceIds.push(entry.id);
    }
    if (input.registerSourceId && input.registerStatus === "available") {
      evidenceIds.push(input.registerSourceId);
    }

    trace.push({
      step: 4,
      check: "check_window_expired",
      result: "decided",
      detail: `Elapsed ${elapsedDays} days exceeds policy ${activePolicy.id} window of ${activePolicy.windowDays} days with no covering exception.`,
    });
    addSkippedSteps(trace, 5, 4);

    return buildResult({
      caseId: input.caseId,
      decision: "reject",
      reasonCode: "WINDOW_EXPIRED",
      evidenceIds,
      missingFields: [],
      explanation: `Rejected because ${elapsedDays} days elapsed since purchase (${transaction.purchaseDate}), exceeding the ${activePolicy.windowDays}-day window in policy ${activePolicy.id} with no covering verified exception.`,
      trace,
    });
  }

  trace.push({
    step: 4,
    check: "check_window_expired",
    result: "pass",
    detail: `Elapsed ${elapsedDays} days does not exceed policy window of ${activePolicy.windowDays} days.`,
  });

  // Step 5: elapsedDays <= windowDays.
  trace.push({
    step: 5,
    check: "check_policy_allows",
    result: "decided",
    detail: `Elapsed ${elapsedDays} days is within policy ${activePolicy.id} window of ${activePolicy.windowDays} days.`,
  });

  return maybeEscalateHighValue(
    [activePolicy.id, transaction.id, ...ticketIds],
    transaction.amount,
    `Approved under policy ${activePolicy.id}: ${elapsedDays} days elapsed is within the ${activePolicy.windowDays}-day return window.`,
  );
}
