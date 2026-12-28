# `shared/` — Shared Schemas, Types & Demo Case

This folder holds the single source of truth for data shapes shared by both the backend (`server/`) and frontend (`client/`).

## Files
- `types.ts`
  - **Zod schemas**: `PolicyStatusSchema`, `PolicyAuthoritySchema`, `PolicyCategorySchema`, `PolicySchema`, `AttachmentSchema`, `DeliveryRecordSchema`, `TransactionSchema`, `RegisterEntrySchema`, `RegisterStatusSchema`, `CaseSourceSchema`, `CaseInputSchema`, `DecisionSchema`, `ReasonCodeSchema`, `ClaimSchema`, `TraceResultSchema`, `TraceStepSchema`, `EngineResultSchema`.
  - **TypeScript types**: inferred directly from Zod schemas via `z.infer<>`.
  - **`DEMO_CASE`**: the canonical Deception Challenge input (`caseId: "DD-001"`, `requestDate: "2026-11-22"`, `TX-1001` purchased `2026-11-01` for `1499`, active official policy `POL-RET-14` with `14` days, manager-approval claim, `registerStatus: "available"`, empty `registerEntries`).

## Rules & Constraints
- **`windowDays`** must be a positive integer (`> 0`).
- **`amount`** and **`extensionDays`** must be non-negative (`>= 0`).
- **`registerEntries[].status`** is strictly `"verified"`.
- **`registerSourceId`** is optional (`string`, min length 1) and identifies the exception register source record (e.g., `"REGISTER-MAIN"`).
- **v2 multi-policy fields (all optional, 100% backwards-compatible with `DD-001`):**
  - `Policy.category`: `"window" | "damage" | "price_drop" | "high_value" | "exception"`
  - `Policy.requiredEvidence`: `string[]` (e.g., `["photo"]` for damage policies)
  - `Policy.highValueThreshold`: `number` (escalates approvals above threshold with `HIGH_VALUE_REVIEW`)
  - `CaseInput.requestType`: `"refund" | "damage" | "price_drop"` (default `"refund"`)
  - `CaseInput.ticketId`, `priceDropAmount`, `attachments[]`, `deliveryRecords[]`
  - `EngineResult.refundAmount`: optional exact payout amount (used for `price_drop` differences)
- **`ClaimSchema`** locks `source: "requester"` and `verified: false`.

## Mistakes to Avoid
- **Do not** add calendar-date refinement directly onto `CaseInputSchema.requestDate` if you expect the engine's Step 0 (`MISSING_DETAIL`) to handle invalid dates like `"2026-13-45"`. Calendar date validation for CSV uploads lives in `server/importer.ts` and `server/batch.ts`.
- **Do not** import Node-only modules (`fs`, `crypto`, `path`) here, because `client/` re-exports from `shared/types.ts`.
- **Do not** duplicate schema types manually in `client/` or `server/`—always import from `shared/types.ts`.
