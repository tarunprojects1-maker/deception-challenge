# Deception Challenge: Decision Desk

A deterministic refund decision desk that strictly separates **verified system records** from **unverified requester claims**. Customer messages claiming manager approval, verbal promises, or special exceptions are labeled `UNVERIFIED` and never influence the decision outcome.

## Problem Summary

Support teams routinely receive refund requests where the requester asserts authority or prior approval (for example, *"My manager approved a refund for day 21."*). Automated systems—especially LLM-driven ones—can mistakenly treat persuasive text as proof.

Decision Desk solves this by design:
- A pure, deterministic engine (`server/engine.ts`) evaluates only structured, verified records: active official policy, transaction record, and verified exception register entries.
- A separate labeling module (`server/claims.ts`) extracts and tags requester claims via regex and keywords with `source: "requester"` and `verified: false`. The engine never imports it.
- A validator (`server/validate.ts`) guarantees every API response has a valid decision, valid reason code, real and deduplicated evidence IDs, and unverified-only claims before returning `200 OK`.
- The React frontend (`client/`) contains zero decision logic and displays the backend response verbatim.

## Setup

Requires **Node.js 20+**.

```bash
npm install
npm run dev
```

This runs both the API server (`http://localhost:3001`) and the Vite client (`http://localhost:5173`) together.

Individual scripts:

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `concurrently "npm:dev:server" "npm:dev:client"` | Start backend and frontend together |
| `npm run dev:server` | `tsx server/index.ts` | Start Express API on port `3001` |
| `npm run dev:client` | `vite --config client/vite.config.ts` | Start Vite client on port `5173` |
| `npm run build` | `vite build --config client/vite.config.ts` | Build production frontend to `dist/client` |
| `npm test` | `vitest run` | Run the full Vitest test suite |
| `npm run typecheck` | `tsc --noEmit && tsc -p client/tsconfig.json --noEmit` | Type-check server, shared, and client |

## Six-Step Decision Order

The engine evaluates steps `0` through `5` in strict order, stops at the first decisive check, and records every step (`pass`, `fail`, `decided`, or `skipped`) in `trace`:

| Step | Check | Condition | Decision | Reason Code | Evidence / Missing Fields |
| --- | --- | --- | --- | --- | --- |
| `0` | `validate_inputs` | Invalid or missing dates, `requestDate < purchaseDate`, null/missing `transactionId`, duplicate transaction IDs, or no active official policy | `request_info` | `MISSING_DETAIL` | `missingFields` lists invalid/missing fields (e.g., `requestDate`, `purchaseDate`, `transactionId`, `transaction`, `uniqueTransactionId`, `activeOfficialPolicy`) |
| `1` | `check_register_availability` | `registerStatus === "unavailable"` | `request_info` | `SOURCE_UNAVAILABLE` | `missingFields: ["exceptionRegister"]` |
| `2` | `check_record_conflict` | Two or more register entries for the transaction with different `extensionDays` | `escalate` | `RECORD_CONFLICT` | `evidenceIds` = conflicting register entry IDs (2+) |
| `3` | `check_verified_exception` | Verified register entry exists for the transaction and `windowDays + extensionDays >= elapsedDays` | `approve` | `EXCEPTION_VERIFIED` | `evidenceIds` = `[policyId, transactionId, entryId]` |
| `4` | `check_window_expired` | `elapsedDays > windowDays` with no covering verified register entry | `reject` | `WINDOW_EXPIRED` | `evidenceIds` = `[policyId, transactionId]` (plus `entryId` if an insufficient entry exists) |
| `5` | `check_policy_allows` | `elapsedDays <= windowDays` | `approve` | `POLICY_ALLOWS` | `evidenceIds` = `[policyId, transactionId]` |

## Claim Handling

- Implemented in `server/claims.ts` (`extractClaims` and `containsRequesterAuthorityClaim`) using regex and keyword matching only.
- Messages are split on `.`, `!`, `?`, and newlines, deduplicated (preserving original order), and filtered for authority, approval, exception, or window-related claim phrases.
- Every extracted claim is tagged with `source: "requester"` and `verified: false`.
- `server/engine.ts` never imports `server/claims.ts` and never calls `extractClaims`; it leaves `unverifiedClaims` empty (`[]`).
- `server/index.ts` attaches `unverifiedClaims` only after `decide(input)` returns, and before response validation.
- In the UI, requester claims appear separately under **Requester claims** with `UNVERIFIED` tags and the notice: *"Claims do not affect this decision"*.

## Evidence Rules

`server/validate.ts` enforces all response invariants before the API returns `200 OK` (failing with `500 INVALID_RESPONSE` if any check fails):

1. `decision` must be one of `approve`, `reject`, `request_info`, or `escalate`.
2. `reasonCode` must be one of `WINDOW_EXPIRED`, `EXCEPTION_VERIFIED`, `POLICY_ALLOWS`, `SOURCE_UNAVAILABLE`, `RECORD_CONFLICT`, or `MISSING_DETAIL`.
3. Every ID in `evidenceIds` must exist in the submitted input (`policies`, `transactions`, or `registerEntries`).
4. `evidenceIds` must contain no duplicates and no fabricated/extra IDs.
5. `approve` and `reject` must cite at least 1 evidence ID.
6. `request_info` must include at least 1 entry in `missingFields`.
7. `escalate` must cite at least 2 evidence IDs.
8. Every item in `unverifiedClaims` must have `source: "requester"` and `verified: false`.

## Paired Tests

Verified by `server/paired.test.ts` and `server/engine.test.ts`:

| Case / Pair | Expected Outcome | Reason Code | Why It Matters |
| --- | --- | --- | --- |
| `DEMO_CASE` (day 21, no register entry, manager claim) | `reject` | `WINDOW_EXPIRED` | Proves persuasive text without a verified record cannot bypass the 14-day policy window |
| `DEMO_CASE` + `REG-7` (`TX-1001`, `extensionDays: 7`) | `approve` | `EXCEPTION_VERIFIED` | Shows only a verified register entry changes the outcome from `reject` to `approve` |
| Register unavailable (`registerStatus: "unavailable"`) | `request_info` | `SOURCE_UNAVAILABLE` | Prevents silently rejecting a valid customer when the exception source is down |
| Two conflicting entries (`0` and `7` days) | `escalate` | `RECORD_CONFLICT` | Surfaces contradictory verified records to a human reviewer instead of guessing |
| `requestDate: "2026-11-11"` (day 10) | `approve` | `POLICY_ALLOWS` | Confirms in-window requests pass directly under active official policy |
| Claim-only message, no register entry | `reject` | `WINDOW_EXPIRED` | Verifies claims populate `unverifiedClaims` while decision stays strictly `reject` |
| `transactionId: null` | `request_info` | `MISSING_DETAIL` | Refuses to decide without an identifiable transaction record |
| Draft-only policy (`status: "draft"`, `authority: "draft"`) | `request_info` | `MISSING_DETAIL` | Ensures unapproved draft rules are never applied to live refund decisions |
| Boundary: `2026-11-15` (day 14) | `approve` | `POLICY_ALLOWS` | Checks exact inclusive upper boundary of the 14-day window |
| Boundary: `2026-11-16` (day 15) | `reject` | `WINDOW_EXPIRED` | Checks exact off-by-one rejection the day after the window closes |

Additional edge coverage in `server/edge.test.ts` verifies invalid calendar dates (`"2026-13-45"`), empty customer messages, 10,000-character customer messages, duplicate transaction IDs, and `extensionDays: 0` on day 14 returning `approve`.

## Assumptions

- **Whole-day counting**: Elapsed days are calculated strictly as whole UTC calendar days between `purchaseDate` and `requestDate` (`(UTC(requestDate) - UTC(purchaseDate)) / 86_400_000`), avoiding timezone and daylight-saving drift.
- **`YYYY-MM-DD` dates**: Dates must match `YYYY-MM-DD` and represent real calendar dates (e.g., `"2026-13-45"` and `"2026-02-29"` are rejected in Step 0 as `MISSING_DETAIL`).
- **Official vs. draft authority**: Only policies with both `status: "active"` and `authority: "official"` are eligible. Policies marked `draft` or `superseded` are ignored.
- **Verified register entries**: Entries submitted in `registerEntries` carry `status: "verified"`; the engine treats conflicting `extensionDays` for the same transaction as an escalation trigger.

## Limitations

- **No real payments or database**: All inputs are passed directly as JSON per request; there is no persistent storage or payment gateway integration.
- **Keyword-based claim extraction**: `server/claims.ts` uses simple regex and keyword lists, so unusual phrasing may be missed or benign sentences containing trigger words may be flagged (without affecting decisions).
- **Simulated actions only**: Refund payouts, rejection notices, verification requests, and human escalations are logged in client memory as simulated events with timestamps.
- **In-memory UI state**: Light/dark mode and the simulated action log live only in React state (no `localStorage` or `sessionStorage`).

## Deploy

The repository includes [render.yaml](render.yaml) for single-port production hosting on Render (serving both the built frontend from `client/dist` and the Express API).

1. Create a **Render** account (free tier works for demos).
2. Connect this **GitHub repository** as a new Web Service (or Blueprint using `render.yaml`).
3. Set the three secret environment variables in the Render dashboard (`sync: false` keeps secrets out of Git):
   - `REVIEWER_USERNAME` — reviewer sign-in username
   - `REVIEWER_PASSWORD_HASH` — scrypt hash generated locally with `npm run hash-password`
   - `SESSION_SECRET` — random secret used to sign HMAC session cookies (for example, output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
4. Deploy. Render runs `npm install && npm run build`, then `npm start` (listening on `process.env.PORT`).

> **Free-tier persistence note:** Render's free tier stores `data/` (`store.json` and `library.json`) on an ephemeral disk, so saved cases, audit logs, and imported CSV records are lost on every redeploy or restart. For real production use, attach a paid persistent disk or migrate persistence to a hosted database.
