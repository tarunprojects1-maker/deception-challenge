# `server/` — Backend API, Engine, Auth, Storage & Automation

This folder contains the Express 5 + TypeScript backend that evaluates refund requests, isolates requester claims, manages authentication, persists data atomically to JSON files, processes CSV imports/batches, and runs automation pipelines.

## Core Decision & Validation Modules
| File | Responsibility |
| --- | --- |
| `engine.ts` | Pure, deterministic decision engine (`decide(input)`). **Never** imports `claims.ts`, uses no LLM/network/randomness, never mutates `input`, and leaves `unverifiedClaims: []`. Handles multi-policy routing (`window`, `damage` + required photo, `price_drop`, `exception`, `high_value` escalation inside the core API), cross-system `deliveryRecords[]` conflict escalation, duplicate IDs (`MISSING_DETAIL`), `SOURCE_UNAVAILABLE` checked-ID citations, and `registerSourceId` on `WINDOW_EXPIRED` rejects. |
| `claims.ts` | Regex/keyword claim extractor (`extractClaims`, `containsRequesterAuthorityClaim`). Strips invisible/zero-width characters (`\u200B–\u200D`, `\u2060`, `\uFEFF`), folds Cyrillic lookalike homoglyphs to ASCII, detects authority **and** social-pressure/urgency/threat tactics (`PRESSURE_PATTERNS`), splits on `. ! ?` and newlines, deduplicates while preserving order, and labels every claim `source: "requester"`, `verified: false`. |
| `validate.ts` | Post-decision invariant checker (`validateResult(result, input)`). Accepts `ticketId`, `attachments[].id`, `deliveryRecords[].id`, and `registerSourceId` as valid evidence IDs; rejects unknown/duplicate IDs, missing `missingFields` on `request_info`, `< 2` IDs on `escalate`, empty IDs on `approve`/`reject`, or any claim without `verified: false` and `source: "requester"`. |
| `analysis.ts` | Builds fact-checks (`buildFactChecks`), decisive factor (`buildDecisiveFactor`, incl. `HIGH_VALUE_REVIEW`), simulated action logs (`buildSimulatedActions`), zero-touch auto-triage (`computeTriage`, `$2,000` limit), customer reply drafts (`buildDraftReply`, incl. `HIGH_VALUE_REVIEW`), and escalation tickets (`buildEscalationTicket`). |
| `note-check.ts` | Anti-gibberish validation for reviewer override notes (10–500 chars, ≥ 3 words, ≥ 3 real words and ≥ 80% real words). |

## Platform, Security & Automation Modules
| File | Responsibility |
| --- | --- |
| `index.ts` | Express app factory (`createApp()`), deployed commit SHA on `GET /api/health` (`{ status: "ok", commit }`), security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `x-powered-by` disabled), login rate limiting (`429` after 20 failed attempts / 15 min), all API routes, static `client/dist/` serving + SPA fallback in production, and startup inbox watcher. |
| `auth.ts` | Built-in `crypto` auth: `scrypt` hashing (`hashPassword`, async `verifyCredentialsAsync`), `timingSafeEqual`, HMAC-signed 8-hour in-memory sessions, `HttpOnly`/`SameSite=Strict`/`Secure` cookies, malformed cookie `try/catch` (`401` instead of `500`), and expired-session pruning. |
| `store.ts` | Atomic JSON persistence (`data/store.json`): write temp file, then `fs.renameSync`. Manages cases, audit entries, batches, `demoRemoved` metadata, demo/live filtering, daily summaries, auto-triage stats, and delete helpers (`deleteCase`, `deleteBatch`, `removeDemoCases`, `removeLiveCases`). |
| `seed.ts` | 12 realistic demo cases (`SEED_CASES`) run through `decide()` at seed time and tagged `source: "demo"`. Tracks removal persistently via `meta.demoRemoved`. |
| `importer.ts` | `csv-parse` + Zod validation for `policies.csv`, `transactions.csv` (including ISO calendar date check), and `register.csv`. Flags wrong headers, invalid rows, and duplicate IDs with line numbers. Atomic writes to `data/library.json`. |
| `batch.ts` | Batch request CSV parsing (exact 5-column header, max 2,000 rows → `413`), library lookup (`buildCaseInputFromLibrary`), and RFC-4180 CSV export (`formatBatchExportCsv`) with formula-injection neutralization (`'`). |
| `inbox.ts` | Auto-drop CSV watcher polling `data/inbox/` every 5 seconds. Processes valid CSVs, writes results to `data/outbox/`, moves inputs to `data/inbox/processed/`, logs audit entries, and supports safe basename-checked outbox file deletion. |
| `selftest.ts` | Houses both **`verifyStoredCases()`** (re-verifies every real stored case in `store.json` via `POST /api/automation/verify-live`) and **`runSelfTest()`** (14 built-in read-only example scenarios: 10 paired/boundary + 4 adversarial deception tests returning accuracy % and deception-resistance %). |

## Test Suites (15 files, 105 tests)
`engine.test.ts`, `claims.test.ts`, `api.test.ts`, `paired.test.ts`, `edge.test.ts`, `analysis.test.ts`, `store.test.ts`, `cases.test.ts`, `importer.test.ts`, `auth.test.ts`, `batch.test.ts`, `note-check.test.ts`, `automation.test.ts`, `delete.test.ts`, `scorecard-v2.test.ts`.

Run all tests from the project root:
```bash
npm test
```

## API Access Mode (Open for Judge Evaluation)
All `/api/*` routes are directly reachable in the deployed open-access mode (no login wall or env vars required on Render). The hardened `server/auth.ts` module remains intact and unit-tested (`auth.test.ts`) if cookie auth is re-enabled later.

- **Core & Judge:** `GET /api/health`, `POST /api/deception-challenge`, `POST /api/claims`
- **Auth Module:** `POST /api/login`, `POST /api/logout`, `GET /api/me`
- **Cases & Review:** `POST/GET /api/cases`, `POST /api/cases/from-library`, `POST /api/cases/reevaluate-from-library`, `POST /api/cases/clear-live`, `GET/DELETE /api/cases/:id`, `POST /api/cases/:id/review`
- **Data Library & Batches:** `POST /api/import`, `GET/DELETE /api/library`, `POST/GET /api/batches`, `GET/DELETE /api/batches/:id`, `GET /api/batches/:id/export.csv`
- **Analytics & Seed:** `GET /api/stats`, `GET /api/summary`, `GET /api/audit`, `POST /api/seed`, `POST /api/seed/remove-demo`
- **Automation:** `GET /api/automation/inbox`, `POST /api/automation/inbox/run`, `DELETE /api/automation/outbox/:fileName`, `POST /api/automation/verify-live`, `POST /api/automation/self-test`

## Mistakes to Avoid
1. **Stale server process:** After editing any file in `server/`, press `Ctrl + C` and restart `npm start`. Otherwise old routes in memory return `404` or ignore `?include=demo`.
2. **Engine isolation:** Never import `claims.ts` or reference `customerMessage` inside `engine.ts` decision rules.
3. **Express 5 wildcard:** Never use `app.get("*", ...)` — Express 5 requires the regex `/^(?!\/api(?:\/|$)).*/` for the SPA fallback.
4. **Ephemeral disk on free hosts:** `data/store.json`, `data/library.json`, `data/inbox/`, and `data/outbox/` reset on free-tier redeploys/restarts.
