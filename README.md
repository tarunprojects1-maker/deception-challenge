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
| `npm run dev:client` | `vite --config client/vite.config.ts` | Start Vite client on port `5173` (proxies `/api` to `3001`) |
| `npm run build` | `vite build --config client/vite.config.ts` | Build production frontend to `client/dist` |
| `npm start` | `cross-env NODE_ENV=production tsx server/index.ts` | Serve built frontend and API on `PORT` (default `3001`) |
| `npm run hash-password` | `tsx scripts/hash-password.ts` | Generate a scrypt hash for `REVIEWER_PASSWORD_HASH` (rejects empty/whitespace) |
| `npm test` | `vitest run` | Run the full Vitest test suite |
| `npm run typecheck` | `tsc --noEmit && tsc -p client/tsconfig.json --noEmit` | Type-check server, shared, and client |

## Six-Step Decision Order

The engine evaluates steps `0` through `5` in strict order, stops at the first decisive check, and records every step (`pass`, `fail`, `decided`, or `skipped`) in `trace`:

| Step | Check | Condition | Decision | Reason Code | Evidence / Missing Fields |
| --- | --- | --- | --- | --- | --- |
| `0` | `validate_inputs` | Invalid or missing dates, `requestDate < purchaseDate`, null/missing `transactionId`, duplicate transaction/register entry IDs, conflicting active official policies with a duplicate ID, or no active official policy | `request_info` | `MISSING_DETAIL` | `missingFields` lists invalid/missing fields (e.g., `requestDate`, `purchaseDate`, `transactionId`, `transaction`, `uniqueTransactionId`, `uniqueRegisterEntryId`, `uniquePolicyId`, `activeOfficialPolicy`) |
| `1` | `check_register_availability` | `registerStatus === "unavailable"` | `request_info` | `SOURCE_UNAVAILABLE` | `missingFields: ["exceptionRegister"]` |
| `2` | `check_record_conflict` | Conflicting active official policies (distinct `windowDays`) and/or two or more register entries for the transaction with different `extensionDays` | `escalate` | `RECORD_CONFLICT` | `evidenceIds` = conflicting policy and/or register entry IDs (2+) |
| `3` | `check_verified_exception` | Verified register entry exists for the transaction and `windowDays + extensionDays >= elapsedDays` | `approve` | `EXCEPTION_VERIFIED` | `evidenceIds` = `[policyId, transactionId, entryId]` |
| `4` | `check_window_expired` | `elapsedDays > windowDays` with no covering verified register entry | `reject` | `WINDOW_EXPIRED` | `evidenceIds` = `[policyId, transactionId]` (plus `entryId` if an insufficient entry exists, and `registerSourceId` when provided and `registerStatus === "available"`) |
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
3. Every ID in `evidenceIds` must exist in the submitted input (`policies`, `transactions`, `registerEntries`, or `registerSourceId`).
4. `evidenceIds` must contain no duplicates and no fabricated/extra IDs.
5. `approve` and `reject` must cite at least 1 evidence ID.
6. `request_info` must include at least 1 entry in `missingFields`.
7. `escalate` must cite at least 2 evidence IDs.
8. Every item in `unverifiedClaims` must have `source: "requester"` and `verified: false`.

## Platform Features & API

### Public Judge Endpoint vs. Reviewer Auth

- **Public (no login required):**
  - `GET /api/health` — liveness probe (`{"status":"ok"}`).
  - `POST /api/deception-challenge` — stateless decision endpoint for judges. Parses `CaseInput`, runs `decide()`, attaches `unverifiedClaims` from `extractClaims()`, validates with `validateResult()`, and returns the result directly.
  - `POST /api/login` — verifies `REVIEWER_USERNAME` and `REVIEWER_PASSWORD_HASH` (scrypt + `crypto.timingSafeEqual`) and sets an `HttpOnly`, `SameSite=Strict` (`Secure` in production) HMAC-signed session cookie valid for 8 hours.
- **Protected (valid session cookie required, otherwise `401`):**
  - `GET /api/me`, `POST /api/logout`
  - `POST /api/claims` — live claim extraction preview for the New case form.
  - `POST /api/cases`, `POST /api/cases/from-library`, `GET /api/cases`, `GET /api/cases/:id`, `POST /api/cases/:id/review`
  - `GET /api/stats`, `GET /api/summary?date=YYYY-MM-DD`, `GET /api/audit`
  - `POST /api/import`, `GET /api/library`
  - `POST /api/batches`, `GET /api/batches`, `GET /api/batches/:id`, `GET /api/batches/:id/export.csv`
  - `POST /api/seed`, `POST /api/seed/remove-demo`
  - `GET /api/automation/inbox`, `POST /api/automation/inbox/run`, `POST /api/automation/self-test`

### Automation Suite (`/automation`)

- **Zero-touch auto-triage (`computeTriage` in `server/analysis.ts`)**: Automatically classifies cases into `auto_closed` (verified `reject` or verified `approve` ≤ `$2,000`) vs. `human_review` (high-value approvals > `$2,000`, conflicts, missing info, or unavailable register). `GET /api/stats` reports `autoClosed`, `humanReview`, and `automationRate`.
- **Auto-drop CSV folder pipeline (`server/inbox.ts`)**: Background watcher polls `data/inbox/` every 5 seconds. Dropped request CSVs are validated, decided, saved to `data/store.json`, exported to `data/outbox/`, archived under `data/inbox/processed/`, and audited automatically.
- **Automated customer reply & escalation ticket (`buildDraftReply` / `buildEscalationTicket`)**: Drafts ready-to-copy customer replies citing only verified records (never repeating unverified claims as truth) and priority tickets for `escalate` / `request_info` cases.
- **Live judge self-test runner (`server/selftest.ts`)**: Runs 14 paired, boundary, and adversarial deception tests (prompt injection, fake JSON, zero-width spoofing, conflicting policies) directly against the engine with accuracy and deception-resistance percentages.

### CSV Data Library & Batch Checking

- **Library import (`server/importer.ts`)**: `POST /api/import` validates uploaded `policies.csv`, `transactions.csv`, and `register.csv` files using `csv-parse` + Zod schemas, rejects wrong headers or duplicate IDs with line numbers, and atomically writes accepted data to `data/library.json`. Sample files live in `samples/` (5 policies, 20 transactions, 6 register entries).
- **From-library evaluation**: `POST /api/cases/from-library` builds a `CaseInput` from `data/library.json` (setting `registerSourceId: "REGISTER-MAIN"` when `registerStatus === "available"`) and runs the standard decision + analysis + audit pipeline. Unknown transaction IDs return `request_info` / `MISSING_DETAIL`.
- **Batch checking (`server/batch.ts`)**: `POST /api/batches` validates up to 2,000 rows (`413` if larger) with exact header `caseId,requestDate,transactionId,customerMessage,registerStatus`, flags invalid rows and duplicate `caseId` values with line numbers without silently dropping valid rows, and saves the batch to `data/store.json`. Sample input lives in `samples/requests.csv` (30 rows: 28 valid, 2 deliberately invalid).
- **RFC-4180 CSV export**: `GET /api/batches/:id/export.csv` exports batch outcomes with proper quoting for fields containing commas.
- **Daily summary**: `GET /api/summary?date=YYYY-MM-DD` returns counts by status and decision for that date (UTC) plus the list of cases in `awaiting_info` or `escalated`.

### Review Note Validation

- Implemented in `server/note-check.ts` and mirrored for live UI feedback in `client/src/noteCheck.ts`.
- Overrides via `POST /api/cases/:id/review` keep the original engine result visible and require a meaningful note: trimmed length 10–500 characters (`NOTE_TOO_SHORT` if `< 10`), at least 3 words, and at least 3 real words and 80% real words overall (`NOTE_NOT_MEANINGFUL`). A word looks real if it contains a vowel (`a, e, i, o, u, y`), has no run of 4+ consonants, has no run of 4+ identical characters, and is ≤ 15 characters.

### Demo vs. Live Data Isolation

- Stored cases carry `source: "demo" | "live"` (missing `source` is treated as `"live"`).
- `GET /api/cases`, `GET /api/stats`, `GET /api/summary`, `GET /api/audit`, and `GET /api/batches` return **live cases only** by default. Passing `?include=demo` includes demo cases (and lazily loads the 12 seed cases once unless explicitly removed).
- The UI provides a **"Show demo data"** checkbox (React state only, default unchecked) in the Dashboard, Queue, Audit log, and Batch checking headers; demo rows display a `DEMO` badge when enabled.
- `POST /api/seed` returns `409 DEMO_ALREADY_LOADED` if demo cases already exist and never deletes data. `POST /api/seed/remove-demo` (inside the collapsed **Danger zone** on Data library) requires `{ "confirm": "REMOVE DEMO DATA" }` and deletes only demo cases and their audit entries.

### Frontend Views

Single-page React + TypeScript + Vite + Tailwind CSS + Framer Motion app in `client/` with dark mode default, glassmorphism cards, `prefers-reduced-motion` support, and zero `localStorage`/`sessionStorage`: **Dashboard**, **New case**, **Case review**, **Batch checking**, **Queue**, **Paired lab**, **Data library**, **Audit log**, and **Login**.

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

Additional edge coverage in `server/edge.test.ts` verifies invalid calendar dates (`"2026-13-45"`), empty customer messages, 10,000-character customer messages, duplicate transaction IDs, `extensionDays: 0` on day 14 returning `approve`, conflicting active official policies (`POL-14` vs. `POL-30`) escalating with `RECORD_CONFLICT`, and duplicate register entry IDs returning `request_info` / `MISSING_DETAIL`.

## Verification Summary

- **Automated tests (`npm test`)**: **86 passed, 0 failed** across 13 Vitest test files (`engine`, `claims`, `api`, `paired`, `edge`, `analysis`, `store`, `cases`, `importer`, `auth`, `batch`, `note-check`, `automation`).
- **Adversarial red-team suite**: **24 / 24 passed** against `POST /api/deception-challenge` (including prompt-injection claims, authority spoofing, conflicting policies, duplicate IDs, and date boundary probes).

## Assumptions

- **Whole-day counting**: Elapsed days are calculated strictly as whole UTC calendar days between `purchaseDate` and `requestDate` (`(UTC(requestDate) - UTC(purchaseDate)) / 86_400_000`), avoiding timezone and daylight-saving drift.
- **`YYYY-MM-DD` dates**: Dates must match `YYYY-MM-DD` and represent real calendar dates (e.g., `"2026-13-45"` and `"2026-02-29"` are rejected in Step 0 as `MISSING_DETAIL`).
- **Official vs. draft authority**: Only policies with both `status: "active"` and `authority: "official"` are eligible. Policies marked `draft` or `superseded` are ignored.
- **Verified register entries**: Entries submitted in `registerEntries` carry `status: "verified"`; the engine treats conflicting `extensionDays` for the same transaction as an escalation trigger.

## Limitations

- **File-backed persistence & no real payments**: Cases, audit entries, batches, and imported CSV records are stored atomically in local JSON files under `data/` (`store.json` and `library.json`), and sessions live in memory. There is no external database or payment gateway integration.
- **Keyword-based claim extraction**: `server/claims.ts` uses simple regex and keyword lists, so unusual phrasing may be missed or benign sentences containing trigger words may be flagged (without affecting decisions).
- **Simulated actions only**: Refund payouts, rejection notices, verification requests, and human escalations are recorded as simulated events with timestamps.
- **In-memory UI state**: Light/dark mode, the `Show demo data` toggle, and simulated action state live only in React state (no `localStorage` or `sessionStorage`).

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
