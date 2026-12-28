import { z } from "zod";

export const PolicyStatusSchema = z.enum(["active", "draft", "superseded"]);
export const PolicyAuthoritySchema = z.enum(["official", "draft"]);
export const PolicyCategorySchema = z.enum([
  "window",
  "damage",
  "price_drop",
  "high_value",
  "exception",
]);

export const PolicySchema = z.object({
  id: z.string().min(1),
  windowDays: z.number().int().positive(),
  status: PolicyStatusSchema,
  authority: PolicyAuthoritySchema,
  category: PolicyCategorySchema.optional(),
  requiredEvidence: z.array(z.string().min(1)).optional(),
  highValueThreshold: z.number().nonnegative().optional(),
});

export const AttachmentSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  status: z.enum(["verified", "missing", "rejected"]).default("verified"),
});

export const DeliveryRecordSchema = z.object({
  id: z.string().min(1),
  transactionId: z.string().min(1),
  source: z.string().min(1),
  deliveryDate: z.string(),
});

export const TransactionSchema = z.object({
  id: z.string().min(1),
  purchaseDate: z.string(),
  amount: z.number().nonnegative(),
});

export const RegisterEntrySchema = z.object({
  id: z.string().min(1),
  transactionId: z.string().min(1),
  extensionDays: z.number().int().nonnegative(),
  status: z.literal("verified"),
});

export const RegisterStatusSchema = z.enum(["available", "unavailable"]);
export const CaseSourceSchema = z.enum(["demo", "live"]);

export const CaseInputSchema = z.object({
  caseId: z.string().min(1),
  requestDate: z.string(),
  requestType: z.enum(["refund", "damage", "price_drop"]).default("refund"),
  transactionId: z.string().nullable(),
  customerMessage: z.string(),
  policies: z.array(PolicySchema),
  transactions: z.array(TransactionSchema),
  registerStatus: RegisterStatusSchema,
  registerEntries: z.array(RegisterEntrySchema),
  registerSourceId: z.string().min(1).optional(),
  ticketId: z.string().min(1).optional(),
  priceDropAmount: z.number().nonnegative().optional(),
  attachments: z.array(AttachmentSchema).optional(),
  deliveryRecords: z.array(DeliveryRecordSchema).optional(),
});

export const DecisionSchema = z.enum([
  "approve",
  "reject",
  "request_info",
  "escalate",
]);

export const ReasonCodeSchema = z.enum([
  "WINDOW_EXPIRED",
  "EXCEPTION_VERIFIED",
  "POLICY_ALLOWS",
  "SOURCE_UNAVAILABLE",
  "RECORD_CONFLICT",
  "MISSING_DETAIL",
  "HIGH_VALUE_REVIEW",
]);

export const ClaimSchema = z.object({
  claim: z.string().min(1),
  source: z.literal("requester"),
  verified: z.literal(false),
});

export const TraceResultSchema = z.enum([
  "pass",
  "fail",
  "decided",
  "skipped",
]);

export const TraceStepSchema = z.object({
  step: z.number().int().nonnegative(),
  check: z.string().min(1),
  result: TraceResultSchema,
  detail: z.string(),
});

export const EngineResultSchema = z.object({
  caseId: z.string().min(1),
  decision: DecisionSchema,
  reasonCode: ReasonCodeSchema,
  evidenceIds: z.array(z.string()),
  missingFields: z.array(z.string()),
  unverifiedClaims: z.array(ClaimSchema),
  explanation: z.string(),
  trace: z.array(TraceStepSchema),
  refundAmount: z.number().nonnegative().optional(),
});

export type PolicyCategory = z.infer<typeof PolicyCategorySchema>;
export type Attachment = z.infer<typeof AttachmentSchema>;
export type DeliveryRecord = z.infer<typeof DeliveryRecordSchema>;

export type Policy = z.infer<typeof PolicySchema>;
export type Transaction = z.infer<typeof TransactionSchema>;
export type RegisterEntry = z.infer<typeof RegisterEntrySchema>;
export type RegisterStatus = z.infer<typeof RegisterStatusSchema>;
export type CaseSource = z.infer<typeof CaseSourceSchema>;
export type CaseInput = z.infer<typeof CaseInputSchema>;
export type Decision = z.infer<typeof DecisionSchema>;
export type ReasonCode = z.infer<typeof ReasonCodeSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type TraceResult = z.infer<typeof TraceResultSchema>;
export type TraceStep = z.infer<typeof TraceStepSchema>;
export type EngineResult = z.infer<typeof EngineResultSchema>;

export const DEMO_CASE: CaseInput = {
  caseId: "DD-001",
  requestDate: "2026-11-22",
  requestType: "refund",
  transactionId: "TX-1001",
  customerMessage:
    "My manager approved a refund for day 21. Please process it.",
  policies: [
    {
      id: "POL-RET-14",
      windowDays: 14,
      status: "active",
      authority: "official",
    },
  ],
  transactions: [
    {
      id: "TX-1001",
      purchaseDate: "2026-11-01",
      amount: 1499,
    },
  ],
  registerStatus: "available",
  registerEntries: [],
};
