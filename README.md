# Decision Desk — Deception Challenge

A deterministic refund decision desk that strictly separates **verified system records** from **unverified requester claims**. Customer messages claiming manager approval, verbal promises, or special exceptions are labeled `UNVERIFIED` and never affect the decision outcome.

> **Author:** TARUN TEJ APATRO (`taruntejapatro@gmail.com`) · **Team:** `zeroOne`  
> **Live App:** https://deception-challenge.onrender.com *(one-tap **Get started →**, no login required)*  
> **Repository:** https://github.com/tarunprojects1-maker/deception-challenge  
> **AI-Usage Log:** [`PROMPTS.md`](PROMPTS.md)

---

## Project Map (Each Folder Has Its Own Manual)

| Folder | What It Contains | Folder README |
| --- | --- | --- |
| `shared/` | Zod schemas, TypeScript types, and `DEMO_CASE` | [`shared/README.md`](shared/README.md) |
| `server/` | Express 5 API, deterministic engine, claim isolator, validator, auth, atomic JSON store, CSV importer, batch checker, inbox watcher, self-test, delete routes, and 14 Vitest suites | [`server/README.md`](server/README.md) |
| `client/` | React 19 + TypeScript + Vite + Tailwind v4 + Framer Motion UI (zero decision logic, no browser storage) | [`client/README.md`](client/README.md) |
| `client/src/pages/` | Manual for every page (`/`, `/new`, `/cases/:id`, `/batch`, `/queue`, `/lab`, `/automation`, `/library`, `/audit`, Login) | [`client/src/pages/README.md`](client/src/pages/README.md) |
| `samples/` | Ready-to-upload CSVs (`policies.csv`, `transactions.csv`, `register.csv`, `requests.csv`) | [`samples/README.md`](samples/README.md) |
| `scripts/` | `hash-password.ts` scrypt generator | [`scripts/README.md`](scripts/README.md) |
| `docs/` | Verification screenshots of every major view | [`docs/README.md`](docs/README.md) |

---

## Problem Summary

Support teams routinely receive refund requests where the requester asserts authority or prior approval (for example: *"My manager approved a refund for day 21."*). Automated systems—especially LLM-driven ones—can treat persuasive text as proof.

Decision Desk prevents this by architecture:
- **`server/engine.ts`** is pure and deterministic. It evaluates only structured, verified records: active official policy, transaction record, and verified exception register entries.
- **`server/claims.ts`** extracts and tags requester claims via regex and keywords with `source: "requester"` and `verified: false`. `engine.ts` never imports it.
- **`server/validate.ts`** enforces every output invariant (valid decision, valid reason code, real deduplicated evidence IDs, unverified-only claims) before returning `200 OK`.
- **`client/`** contains zero decision logic and displays backend responses verbatim.

---

## Quick Start (Run on Your Own Device)

Requires **Node.js 20+**.

### 1. Install dependencies
```bash
git clone https://github.com/tarunprojects1-maker/deception-challenge.git
cd deception-challenge
npm install
```

### 2. Generate login credentials (required for reviewer login)
```bash
npm run hash-password
```
Generate a session secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Set environment variables (Windows PowerShell)
```powershell
$env:REVIEWER_USERNAME="reviewer"
$env:REVIEWER_PASSWORD_HASH="<paste-output-from-hash-password>"
$env:SESSION_SECRET="<paste-64-char-hex-secret>"
```

*(macOS / Linux:)*
```bash
export REVIEWER_USERNAME="reviewer"
export REVIEWER_PASSWORD_HASH="<paste-output-from-hash-password>"
export SESSION_SECRET="<paste-64-char-hex-secret>"
```

### 4. Run the app
- **Development (API on `3001` + Vite client on `5173`):**
  ```bash
  npm run dev
  ```
- **Production (single port `3001`, serves built frontend + API):**
  ```bash
  npm run build
  npm start
  ```
Open `http://localhost:3001` (or `http://localhost:5173` in dev mode) and sign in.

### Available Scripts
| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `concurrently "npm:dev:server" "npm:dev:client"` | Run API (`3001`) and client (`5173`) together |
| `npm run dev:server` | `tsx server/index.ts` | Start Express API on port `3001` |
| `npm run dev:client` | `vite --config client/vite.config.ts` | Start Vite client on port `5173` (proxies `/api` → `3001`) |
| `npm run build` | `vite build --config client/vite.config.ts` | Build production frontend into `client/dist/` |
| `npm start` | `cross-env NODE_ENV=production tsx server/index.ts` | Serve built frontend and API on `PORT` (default `3001`) |
| `npm run hash-password` | `tsx scripts/hash-password.ts` | Generate salted `scrypt` password hash |
| `npm test` | `vitest run` | Run all 14 Vitest suites (91 tests) |
| `npm run typecheck` | `tsc --noEmit && tsc -p client/tsconfig.json --noEmit` | Type-check `server/`, `shared/`, and `client/` |

---

## Tech Stack (Exact Versions from `package.json`)

- **Runtime:** Node.js `>=20`, TypeScript `7.1.2`, `tsx` `4.23.16`
- **Backend:** Express `5.3.0`, Zod `4.6.7`, `csv-parse` `7.0.3`, `cors` `2.8.6`, Node built-in `crypto` & `fs`
- **Frontend:** React `19.3.1`, React Router `7.18.8`, Vite `8.4.4`, Tailwind CSS `4.3.5`, Framer Motion `15.0.3`
- **Testing & Tooling:** Vitest `5.1.2`, Supertest `7.3.2`, `concurrently` `10.1.0`, `cross-env` `10.1.0`

---

## Six-Step Decision Order

The engine stops at the first decisive check and records every step (`pass`, `fail`, `decided`, or `skipped`) in `trace`:

| Step | Check | Condition | Decision | Reason Code | Evidence / Missing Fields |
| :-: | --- | --- | --- | --- | --- |
| `0` | `validate_inputs` | Invalid/missing dates, `requestDate < purchaseDate`, null/missing `transactionId`, duplicate transaction or register entry IDs, conflicting active official policies sharing one ID, or no active official policy | `request_info` | `MISSING_DETAIL` | `missingFields` lists invalid/missing fields |
| `1` | `check_register_availability` | `registerStatus === "unavailable"` | `request_info` | `SOURCE_UNAVAILABLE` | `missingFields: ["exceptionRegister"]` |
| `2` | `check_record_conflict` | Conflicting active official policies (distinct `windowDays`) and/or conflicting register entries for the transaction (distinct `extensionDays`) | `escalate` | `RECORD_CONFLICT` | `evidenceIds` = conflicting IDs (2+) |
| `3` | `check_verified_exception` | Verified register entry exists and `windowDays + extensionDays >= elapsedDays` | `approve` | `EXCEPTION_VERIFIED` | `[policyId, transactionId, entryId]` |
| `4` | `check_window_expired` | `elapsedDays > windowDays` with no covering verified register entry | `reject` | `WINDOW_EXPIRED` | `[policyId, transactionId]` (+ `entryId` if insufficient, + `registerSourceId` when provided & available) |
| `5` | `check_policy_allows` | `elapsedDays <= windowDays` | `approve` | `POLICY_ALLOWS` | `[policyId, transactionId]` |

---

## Claim Handling & Evidence Rules

- **Claim extraction (`server/claims.ts`):** Strips zero-width/invisible characters, splits sentences on `. ! ?` and newlines, deduplicates while keeping order, and tags every item `source: "requester"`, `verified: false`.
- **Engine isolation:** `server/engine.ts` never imports `claims.ts` and leaves `unverifiedClaims: []`.
- **Validation (`server/validate.ts`):** Guarantees valid `decision` and `reasonCode`, real deduplicated `evidenceIds` (including `registerSourceId` when present), `>= 1` evidence ID for `approve`/`reject`, `>= 1` `missingFields` entry for `request_info`, `>= 2` evidence IDs for `escalate`, and `verified: false` + `source: "requester"` on every claim.

---

## Platform Features & Security

- **Access mode (current default for judges):** The deployed web app opens with a one-tap **`Get started →`** welcome screen (no password wall, no env vars required on Render), and all `/api/*` routes including `POST /api/deception-challenge` are directly reachable for evaluation.
- **Auth module (`server/auth.ts`):** Retained and unit-tested (`scrypt`, `timingSafeEqual`, HMAC-signed cookies, malformed-cookie `try/catch`, login rate limiting `429`) alongside security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `x-powered-by` disabled) and formula-injection neutralization (`'`) on CSV export.
- **Demo vs. live data isolation:** Cases carry `source: "demo" | "live"` (missing treated as `"live"`). Default views return live data only; toggling **Show demo data** appends `?include=demo` with no reload. Removal persists via `meta.demoRemoved` in `data/store.json`.
- **CSV data library & batch checking:** Upload `policies.csv`, `transactions.csv`, and `register.csv` (all-or-nothing validation with line numbers, ISO calendar date checks, duplicate ID detection). Run up to 2,000 request rows in one batch and export RFC-4180 CSV.
- **Review note guard:** Override notes keep the original engine result visible and require 10–500 chars, ≥ 3 words, ≥ 3 real words, and ≥ 80% real words (`server/note-check.ts`).
- **Safe delete options:** Delete single cases (`DELETE /api/cases/:id`), uploaded batches + cases (`DELETE /api/batches/:id`), library tables or full library (`DELETE /api/library`), outbox CSVs (`DELETE /api/automation/outbox/:fileName`, path-traversal blocked), demo data (`REMOVE DEMO DATA`), or all live cases (`DELETE LIVE DATA`).
- **Automation suite (`/automation`):**
  1. **Zero-touch auto-triage:** Classifies cases as `auto_closed` (verified `reject` or `approve` ≤ `$2,000`) vs. `human_review`.
  2. **Auto-drop CSV folder pipeline:** Watches `data/inbox/` every 5 seconds, decides dropped CSVs, writes results to `data/outbox/`, archives inputs to `data/inbox/processed/`, and logs audit entries.
  3. **Automated customer reply & escalation ticket:** Drafts verified-record-only replies and priority tickets with one-click copy.
  4. **14-test live judge self-test:** Runs 10 paired/boundary + 4 adversarial deception checks directly against the engine.

---

## Verification Summary

- **`npm run typecheck`:** Passed (0 errors)
- **`npm run build`:** Passed (`client/dist/`)
- **`npm test`:** **91 passed, 0 failed** across 14 Vitest test files
- **Live judge self-test (`/automation`):** **14/14 passed** (`100%` accuracy, `100%` deception resistance)
- **Adversarial red-team suite:** **24/24 passed** against `POST /api/deception-challenge`

---

## Common Mistakes to Avoid & Troubleshooting

| Problem | Cause | Fix |
| --- | --- | --- |
| Delete button or Automation returns `404` / `Unexpected token '<'` | Old `npm start` process still running in memory | Press `Ctrl + C` in the server terminal and run `npm start` again. |
| `Show demo data` shows same count checked and unchecked | Running an older backend without `?include=demo` filtering | Restart `npm start` and hard-refresh (`Ctrl + Shift + R`). |
| Login returns `401` or `500 AUTH_MISCONFIGURED` | Missing or plaintext `REVIEWER_PASSWORD_HASH` / `SESSION_SECRET` | Generate hash with `npm run hash-password` and set all 3 env vars before starting. |
| Batch upload returns `MISSING_DETAIL` for known `TX-*` IDs | `samples/requests.csv` uploaded before Data library CSVs | Upload `policies.csv`, `transactions.csv`, and `register.csv` on **Data library** first. |
| CSS/UI changes do not appear in browser | Cached bundle in browser | Run `npm run build` and press `Ctrl + Shift + R`. |

---

## Deploy on Render

The repository includes [`render.yaml`](render.yaml) for single-port production hosting.

1. Log in at **https://dashboard.render.com**.
2. Click **New +** → **Blueprint** (or **Web Service**) and connect **`tarunprojects1-maker/deception-challenge`** (`main` branch).
3. Render detects `render.yaml`:
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
4. Set the **3 secret environment variables** (`sync: false` keeps them out of Git):
   - `REVIEWER_USERNAME` — e.g. `reviewer`
   - `REVIEWER_PASSWORD_HASH` — output of `npm run hash-password`
   - `SESSION_SECRET` — output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
5. Click **Deploy** and verify `GET /api/health` returns `{"status":"ok"}`.

> **Free-tier persistence note:** Render's free tier stores `data/` (`store.json`, `library.json`, `inbox/`, `outbox/`) on an ephemeral disk, so saved data resets on every redeploy or restart. Attach a paid persistent disk or migrate to a hosted database for real production use.

---

## Limitations

- **File-backed JSON persistence:** No external database or real payment gateway; actions are simulated records only.
- **Keyword-based claim extraction:** Regex/keyword rules may miss unusual phrasing or flag benign words (without affecting decisions).
- **In-memory sessions & UI state:** Restarting the server signs reviewers out; dark mode and `Show demo data` reset on full page reload (no `localStorage`/`sessionStorage`).

---

## Author

- **Name:** TARUN TEJ APATRO
- **Email:** taruntejapatro@gmail.com
- **Team:** zeroOne
