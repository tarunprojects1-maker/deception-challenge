import {
  DecisionSchema,
  ReasonCodeSchema,
  type CaseInput,
  type EngineResult,
} from "../shared/types";

export interface ValidationOutcome {
  valid: boolean;
  errors: string[];
}

export function validateResult(
  result: EngineResult,
  input: CaseInput,
): ValidationOutcome {
  const errors: string[] = [];

  if (!DecisionSchema.safeParse(result.decision).success) {
    errors.push(`Invalid decision: ${String(result.decision)}`);
  }

  if (!ReasonCodeSchema.safeParse(result.reasonCode).success) {
    errors.push(`Invalid reasonCode: ${String(result.reasonCode)}`);
  }

  const validIds = new Set<string>([
    ...input.policies.map((p) => p.id),
    ...input.transactions.map((t) => t.id),
    ...input.registerEntries.map((r) => r.id),
    ...(input.registerSourceId ? [input.registerSourceId] : []),
    ...(input.ticketId ? [input.ticketId] : []),
    ...(input.attachments ?? []).map((a) => a.id),
    ...(input.deliveryRecords ?? []).map((d) => d.id),
  ]);

  const seenEvidence = new Set<string>();
  for (const id of result.evidenceIds) {
    if (!validIds.has(id)) {
      errors.push(`Unknown evidence ID: ${id}`);
    }
    if (seenEvidence.has(id)) {
      errors.push(`Duplicate evidence ID: ${id}`);
    }
    seenEvidence.add(id);
  }

  if (
    (result.decision === "approve" || result.decision === "reject") &&
    result.evidenceIds.length === 0
  ) {
    errors.push(`Decision "${result.decision}" must include at least 1 evidence ID`);
  }

  if (
    result.decision === "request_info" &&
    result.missingFields.length === 0
  ) {
    errors.push('Decision "request_info" must include at least 1 missing field');
  }

  if (result.decision === "escalate" && result.evidenceIds.length < 2) {
    errors.push('Decision "escalate" must include at least 2 evidence IDs');
  }

  for (let i = 0; i < result.unverifiedClaims.length; i++) {
    const item = result.unverifiedClaims[i];
    if (item.verified !== false) {
      errors.push(`Claim at index ${i} must have verified: false`);
    }
    if (item.source !== "requester") {
      errors.push(`Claim at index ${i} must have source: "requester"`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
