# AI-Usage Log — `PROMPTS.md`

- **Project:** Decision Desk — Deception Challenge
- **Author:** TARUN TEJ APATRO (`taruntejapatro@gmail.com`)
- **Team:** `zeroOne`
- **Repository:** https://github.com/tarunprojects1-maker/deception-challenge
- **Live URL:** https://deception-challenge.onrender.com
- **Pre-built code disclosure:** None. Built from scratch during the hackathon using AI-assisted coding (**Antigravity**) with human direction, manual testing, auditing, screenshots, and deployment.
- **Runtime AI disclosure:** The deployed app uses **zero external LLM/AI APIs** at runtime. All refund decisions run through a pure, deterministic TypeScript engine (`server/engine.ts`).

---

## How This Log Is Organized

To make evaluation fast and clear for judges, the prompts and results are separated into:
1. **Backend** — deterministic decision engine, claim isolation, APIs, persistence, CSV pipelines, security, and automation.
2. **Frontend** — React interface, multi-page platform, themes, animations, UX polish, `About` modal, and one-tap `Get started →` welcome screen.
3. **Testing, Audits, Docs & Deployment** — adversarial red-team audits, bug fixes, screenshots, folder-by-folder READMEs, GitHub push, and Render deployment.

---

## 1. Backend Prompts (Server, Engine, Data & Automation)

| # | Commit | Prompt Given (Goal) | What Was Built / Outcome | Verification |
| :-: | --- | --- | --- | --- |
| B1 | `693816b` | Read `SPEC.md` and build the complete Node 20+ TypeScript backend: `shared/types.ts`, pure deterministic `server/engine.ts`, isolated `server/claims.ts`, `server/validate.ts`, Express API (`POST /api/deception-challenge`, `GET /api/health`), and 5 test suites. | Implemented exact 6-step decision order, regex/keyword claim tagging (`source: "requester"`, `verified: false`), and post-decision invariant validation. Verified `engine.ts` never imports `claims.ts`. | **35/35** tests passing |
| B2 | `d5d0b44` | Add backend platform modules (`server/analysis.ts`, `server/store.ts`, `server/seed.ts`): fact-checks, decisive factor, simulated actions, atomic JSON persistence, 12 seeded demo cases, overrides, stats, and audit endpoints. | Added `POST/GET /api/cases`, `POST /api/cases/:id/review`, `GET /api/stats`, `GET /api/audit`, `POST /api/seed`. Every seed case runs through `decide()`. | **46/46** tests passing |
| B3 | `b19678e` | Add CSV data library import using `csv-parse` + Zod (`policies.csv`, `transactions.csv`, `register.csv`), line-numbered error reporting, duplicate-ID detection, and atomic `data/library.json`. | Created `samples/` CSVs, `server/importer.ts`, `POST /api/import`, `GET /api/library`, and `POST /api/cases/from-library` (returns `MISSING_DETAIL` for unknown `transactionId`). | **51/51** tests passing |
| B4 | `371c555` | Add reviewer auth (`scrypt` + `timingSafeEqual` + HMAC-signed 8h in-memory sessions), `scripts/hash-password.ts`, single-port production serving (`npm start` via `cross-env`), `render.yaml`, and `.env.example`. | Built `server/auth.ts`, `POST /api/login`, `POST /api/logout`, `GET /api/me`, and SPA fallback serving `client/dist/`. | **57/57** tests passing |
| B5 | `c580116` | Remove leftover scaffolding (`server/test-auth.ts`) and reject empty/whitespace passwords in `scripts/hash-password.ts` (exit code `1`). | Cleaner codebase and safer password hash CLI. | Cleanup verified |
| B6 | `e8a7a9b` | Add optional `registerSourceId` to `CaseInput` and cite it (e.g., `REGISTER-MAIN`) on `WINDOW_EXPIRED` rejects when the register is available. | Updated `shared/types.ts`, `server/engine.ts`, `server/validate.ts`, `server/analysis.ts`, and seed data without changing any decision outcome. | **59/59** tests passing |
| B7 | `eccd606` | Keep `POST /api/deception-challenge` public for judges; add CSV batch checking (`server/batch.ts`, max 2,000 rows → `413`), RFC-4180 export CSV, daily summary (`/api/summary`), and 30-row `samples/requests.csv`. | Public judge API stays open while batch checking validates 28 valid + 2 invalid rows with exact line numbers and exports comma-quoted CSVs. | **64/64** tests passing |
| B8 | `9b9f962` | Separate demo data (`source: "demo"`) from live data (`source: "live"`). Return live cases by default; support `?include=demo`, `409 DEMO_ALREADY_LOADED`, and exact-phrase `REMOVE DEMO DATA`. | Live uploads stay isolated from demo data; demo removal never touches live cases or the library. | **66/66** tests passing |
| B9 | `294aff1` | Add server-side anti-gibberish reviewer note check (`server/note-check.ts`) and auto-load demo cases once when `?include=demo` is requested (unless explicitly removed). | Rejects short (`NOTE_TOO_SHORT`) and random-letter notes (`NOTE_NOT_MEANINGFUL`); accepts meaningful explanations. | **72/72** tests passing |
| B10 | `af69f11` | Fix 2 engine edge cases caught during the 24-test adversarial red-team audit: conflicting active official policies (`RECORD_CONFLICT`) and duplicate register entry IDs (`MISSING_DETAIL` instead of `500`). | Updated `server/engine.ts` and added regression tests in `server/edge.test.ts`. | **74/74** unit tests; **24/24** adversarial checks |
| B11 | `ac7378f` | Fix all bugs found in full security/edge audit: malformed cookie `500` crash, async `scrypt`, session pruning, HTTP security headers, login rate limit (`429`), CSV formula-injection neutralization, ISO calendar date check on `transactions.csv`, policy-conflict decisive factor wording, zero-width char stripping in `claims.ts`, and persistent `meta.demoRemoved`. | Added 7 targeted regression tests across `auth`, `batch`, `importer`, `analysis`, `claims`, and `store`. | **81/81** tests passing |
| B12 | `92e83c7` | Build all 4 automations: (1) zero-touch auto-triage (`$2,000` limit), (2) 5-second `data/inbox/` → `data/outbox/` CSV watcher, (3) verified-record-only draft customer replies & escalation tickets, and (4) 14-test live judge self-test runner. | Added `server/inbox.ts`, `server/selftest.ts`, triage/reply/ticket builders in `server/analysis.ts`, and `/api/automation/*` routes. | **86/86** unit tests; **14/14** live self-test |
| B13 | `4c4c532` | Add safe delete endpoints for every uploaded/created data type: single case, batch (+ its cases), library sections/all, outbox CSVs (path-traversal blocked), and typed-confirm bulk live delete (`DELETE LIVE DATA`). | Added `deleteCase`, `deleteBatch`, `removeLiveCases`, `deleteOutboxFile`, and `server/delete.test.ts`. | **91/91** tests passing |
| B14 | `e4a4448` | Remove auth wall on `/api/*` per user request so judges can access the entire deployed desk immediately without passwords or environment variables. | Updated `server/index.ts`, `server/auth.test.ts`, and `server/automation.test.ts` for open-access mode. | **91/91** tests passing |
| B15 | `6c4b2fc` | Harden claim extraction against Unicode Cyrillic homoglyph spoofing (e.g., lookalike `а/е/о/р/с`). | Added homoglyph folding in `server/claims.ts` with regression test. | **92/92** tests passing |
| B16 | `19e0597` | Add real-data verifier so Automation verifies stored user/demo cases in addition to the 14 synthetic benchmark tests. | Added `verifyStoredCases` in `server/selftest.ts` and `POST /api/automation/verify-live` (+ test in `server/automation.test.ts`). | **93/93** tests passing |
| B17 | `2564a23` & `91742d0` | Auto-reevaluate all live cases whenever Data library CSVs are uploaded **or** deleted, so decisions always reflect current verified records. | Added `reevaluateLiveCasesAgainstLibrary` in `server/index.ts`, wired into `POST /api/import`, `DELETE /api/library`, and `POST /api/cases/reevaluate-from-library`, plus 4-step lifecycle test in `server/importer.test.ts`. | **94/94** tests passing |
| B18 | `6550af0` | Deduplicate live case re-analysis and audit entries in place (same live `caseId` updates the existing case & audit row instead of creating `ID-uuid` duplicates). | Updated `evaluateAndSaveCase` in `server/index.ts` and `appendAudit` in `server/store.ts` (+ regression test in `server/cases.test.ts`). | **95/95** tests passing |
| B19 | *(this push)* | **Decision Desk v2 post-hackathon upgrade:** Close every loophole from the official scorecard (1st in Deception Challenge, #3 overall, `68.77/100`). Added multi-policy schema (`window`, `damage` + required photo, `price_drop` 7-day partial refund, `exception`, `high_value` escalation inside `engine.ts`), cross-system `deliveryRecords[]` conflict escalation, checked-ID citations on `SOURCE_UNAVAILABLE`, `PRESSURE_PATTERNS` in `claims.ts`, `HIGH_VALUE_REVIEW` handling in `analysis.ts`, extended `validate.ts`, live `commit` SHA on `GET /api/health`, and `server/scorecard-v2.test.ts` (10 tests). | All 9 official hidden-case patterns pass with exact decisions, reason codes, and evidence IDs while staying 100% backwards-compatible with `DD-001`. | **15/15** suites · **105/105** tests passing |

---

## 2. Frontend Prompts (React UI, Pages, Themes, Motion & UX)

| # | Commit | Prompt Given (Goal) | What Was Built / Outcome | Verification |
| :-: | --- | --- | --- | --- |
| F1 | `77f5fcc` | Build React + TypeScript + Vite + Tailwind CSS frontend in `client/` with zero decision logic, calling `POST /api/deception-challenge`, showing verified records vs. `UNVERIFIED` claims, evidence cards, simulated actions, trace timeline, and theme toggle (no `localStorage`/`sessionStorage`). | Initial responsive UI built cleanly to `client/dist/`. | `npm run build` passed |
| F2 | `9191547` | Build multi-page platform UI (`react-router-dom` + `framer-motion`): Dashboard, New case (live claim highlight), Case review (`/cases/:id`), Queue, Paired lab, and Audit log. | Full reviewer workflow wired to live platform APIs; Paired lab preset showed `REJECT` vs `APPROVE`. | `typecheck` + `build` passed |
| F3 | `b19678e` | Add **Data library** page (`/library`) with CSV upload inputs, count summary, error table with line numbers, and Manual/Library mode toggle on **New case**. | Smooth CSV upload workflow with all-or-nothing error feedback. | `typecheck` + `build` passed |
| F4 | `371c555` | Add login gate UI, sidebar sign-out button, `VITE_API_BASE` same-origin support, and Vite `/api` proxy for local dev. | Single-origin production serving and seamless local dev proxy. | `typecheck` + `build` passed |
| F5 | `eccd606` | Add **Batch checking** page (`/batch`) with CSV upload, summary cards, error table, decision filter chips, CSV download, and Dashboard **Today's summary** date picker. | End-to-end bulk review workflow in the UI. | `typecheck` + `build` passed |
| F6 | `b6aee21` | Add smooth animations with `framer-motion` (button hover/tap, KPI `CountUp`, single-pulse decision badge, step-by-step `TraceTimeline`, slide-in toasts, `layoutId` active nav pill) respecting `prefers-reduced-motion`. | Polished interactions with zero delay to reading decisions. | `typecheck` + `build` passed |
| F7 | `c44ba54` | Add subtle animated background blobs, glassmorphism cards, inline SVG shield `Logo.tsx`, and root `html.dark` theme switching. | Consistent light/dark theming across the entire viewport. | `typecheck` + `build` passed |
| F8 | `a6cab24` & `e7dfe06` | Redesign login/welcome screen with `LoginArt.tsx` (coral/lavender blobs, yellow ellipse, dot grid), per-letter `"DECISION DESK"` fade-in, 4 floating glass tiles, and borderless glass card. | Distinctive welcome screen with visible smooth motion. | `typecheck` + `build` passed |
| F9 | `cac924e`, `556df34`, `7ae6c38` | Apply cohesive glass tokens app-wide, improve dark-mode contrast (solid readable chips, `--dd-*-bar` chart tokens, active nav left accent bar, table dividers), default dark mode, and fix narrow-width wrapping. | High readability verified across all pages in both themes. | Visual browser checks |
| F10 | `9b9f962` & `294aff1` | Add collapsed **Danger zone** on Data library (`REMOVE DEMO DATA` dialog), shared **`Show demo data`** checkbox across Dashboard/Queue/Audit/Batch with `DEMO` badges, and live note validation on Case review. | Instant demo/live switching and disabled override submit on gibberish notes. | `typecheck` + `build` passed |
| F11 | `af69f11` | Polish `EvidenceCards.tsx` so `REGISTER-MAIN` displays category **`Register Source`** and detail **`Verified exception register checked`**. | Clear evidence cards verified on `/cases/DD-001`. | Screenshot updated |
| F12 | `ac7378f` | Nudge top-left decorative yellow oval on mobile login screen (`390×844`) for clean clearance above `DECISION DESK`. | Clean mobile responsiveness with zero overlap. | Verified at `390×844` |
| F13 | `8da2261` | Add **`←` back-arrow navigation** beside **Back to dashboard** on Case review (returns to **New case** or previous page), `cache: "no-store"`, tab-focus auto-refresh, and live `live + demo = total` badge on **Show demo data**. | Instant count feedback without manual reload. | `typecheck` + `build` passed |
| F14 | `92e83c7` & `ccecf48` | Add **Automation** page (`/automation`), `% zero-touch` Dashboard strip, **`AUTO-CLOSED`/`HUMAN REVIEW`** pill, **Automated customer reply** & **Escalation ticket** copy cards, and non-JSON error guard in `api.ts`. Remove stale-backend banner per user request. | Complete automation UI tested live (`14/14` scorecard rendered cleanly). | Screenshot updated |
| F15 | `4c4c532` | Add inline-confirmed delete buttons for single cases, uploaded batches, library tables/all, outbox CSVs, and typed-confirm **Delete all live cases** (`DELETE LIVE DATA`). | Full lifecycle control for user-created and uploaded data. | `typecheck` + `build` passed |
| F16 | `9d47cee` & `ba0918b` | Enlarge `DECISION DESK` welcome title with per-letter passing light shimmer, then extend subtle passing light sweep to buttons, active nav pill, distribution bars, large badges, login tiles/card, and headings (`prefers-reduced-motion` aware). | Smooth cohesive visual polish without modifying backend or layout. | `typecheck` + `build` passed |
| F17 | `04a791e` | Add top-right **About** button & modal (`AboutButton.tsx`) showing `TARUN TEJ APATRO`, `taruntejapatro@gmail.com`, Team `zeroOne`, and GitHub link on both the welcome screen and inside the app. | Verified via live browser QA. | `typecheck` + `build` passed |
| F18 | `46188e1` & `e4a4448` | Replace the username/password login form with a one-tap **`Get started →`** button on the welcome screen (sidebar button updated to **`Back to welcome`**). | Zero-friction access for judges on the live Render URL. | Verified live on Render |
| F19 | `ef29efb` | Fix PageSpeed Insights accessibility/SEO findings on the live site. | Added `<main>` landmark in `LoginPage.tsx`, `<meta name="description">` in `client/index.html`, `client/public/robots.txt`, and `client/public/llms.txt`. | Verified `200 text/plain` on Render |
| F20 | `6c4b2fc` & `19e0597` | Clarify built-in 14-test benchmark wording, boost contrast on welcome top-right buttons, and add **Verify my real stored cases** card on **Automation**. | Clearly distinguishes real-data verification from the in-memory synthetic engine benchmark. | `typecheck` + `build` passed |
| F21 | `a2044f5` & `2564a23` | Default **New case** to blank `From data library` mode (no prefilled fake values), gate demo presets behind `Show demo data`, and auto-build live **Paired lab** comparisons from the uploaded Data library. | App stays clean until data is uploaded or `Show demo data` is toggled; Paired lab now works on real library data too. | `typecheck` + `build` passed |
| F22 | `91742d0` | Show live re-evaluation count toast when uploading or deleting CSVs in **Data library**. | Immediate UI feedback confirming how many live cases updated automatically. | `typecheck` + `build` passed |
| F23 | `c865bd7` | Remove duplicate `Show demo data` checkboxes from Audit log, Automation, Batch checking, Paired lab, and Queue so the single global toggle lives **only on Dashboard**. | Cleaner UI; one toggle controls demo visibility across every page via `AppContext`. | `typecheck` + `build` passed |
| F24 | `5eb7ee2` | Relabel the 14-test card on **Automation** as **Built-in example scenarios (14 reference tests)** with an amber **`EXAMPLE DATA · READ-ONLY`** badge and button **Run 14 example tests**. Sync `server/README.md`, `client/src/pages/README.md`, `README.md`, and `PROMPTS.md`. | Zero confusion between real uploaded data and built-in reference examples for judges and AI evaluators. | `typecheck` + `build` + `94/94` tests |
| F25 | `6550af0` | Persist **New case** draft in `AppContext` (React memory only, no browser storage) across page switches until **`Clear`** or **`Submit override`**, and replace the tiny `←` icon on **Case review** with a labeled **`← Back to New case`** / **`← Back to previous activity`** button. | Users never lose typed data when checking other pages or fixing mistakes on a submitted case. | `typecheck` + `build` + `95/95` tests |
| F26 | `aec5b48` | Add LinkedIn-ready winner portfolio page (`client/public/portfolio.html`) with official scorecard breakdown, judge quote, architecture summary, and v2 roadmap. | Live at `https://deception-challenge.onrender.com/portfolio.html`. | `npm run build` passed |

---

## 3. Testing, Audits, Docs & Deployment Prompts

| # | Commit | Prompt Given (Goal) | Outcome |
| :-: | --- | --- | --- |
| D1 | `c728c15` | Create initial `README.md` and 2-minute `demo-script.md`. | Problem summary, setup, decision order, paired-test table, assumptions, and limitations documented. |
| D2 | `d43a3f8` & `af69f11` | Capture browser verification screenshots (`reject.png`, `approve.png`, `login.png`, `dashboard.png`, `case-review.png`, `paired-lab.png`). | Saved in `docs/screenshots/` and visually inspected. |
| D3 | `92e83c7` | Save live Automation self-test screenshot (`automation.png`). | Captures `14/14` PASS, `100%` accuracy, `100%` deception resistance, `3ms`. |
| D4 | `04a791e` | Write separate `README.md` manuals for every major folder (`shared/`, `server/`, `client/`, `client/src/pages/`, `samples/`, `scripts/`, `docs/`) and upgrade root `README.md` as a complete GitHub manual. | Every folder explains its exact files, commands, and mistakes to avoid. |
| D5 | `57f0601` | Create `PROMPTS.md` (AI-usage log) and update root `README.md` with live Render URL. | Verified live Render URL (`https://deception-challenge.onrender.com`). |
| D6 | `7b07793` | Remove outdated required-login env var placeholders from `.env.example`, `render.yaml`, `README.md`, and `server/README.md` (open-access mode). | Clean zero-env-var config matching actual live deployment. |
| D7 | `0987e25` | Append Section 5 (Quick Inspection Guide for Judges & AI Evaluators) to `PROMPTS.md`. | Gives human judges and AI evaluators a concise end-to-end checklist for every route and endpoint. |

---

## 4. Human Decisions & Review Process
- **Architecture guardrails:** Strictly enforced separation between `server/engine.ts` (verified records only) and `server/claims.ts` (requester claims only).
- **Live debugging & audits:** Personally tested the app on `http://localhost:3001` and requested multiple rounds of audits—leading to real catches (stale server process returning `404`/`401`, malformed-cookie `500`, CSV formula injection, invalid CSV dates, conflicting official policies, duplicate register entry IDs, and demo/live mixing).
- **Judge experience:** Chose one-tap **`Get started →`** open access, added the top-right **About** modal, added live `14/14` self-test verification, added `data/inbox/` → `data/outbox/` automation, recorded the demo video, and deployed live on Render.

---

## 5. Quick Inspection Guide for Judges & AI Evaluators

Use this checklist to inspect every path on **https://deception-challenge.onrender.com** (zero login, password, or API key required):

1. **Enter the app:** Open `/` and tap **`Get started →`**.
2. **Toggle sample data:** On **Dashboard** (`/`), check **`Show demo data`** to load the 12 seeded demo cases (`0 live` → `0 + 12 = 12`). Uncheck it to return to live-only cases.
3. **Verify paired-case logic:** Open **Paired lab** (`/lab`) and click all 4 presets:
   - Demo reject vs verified `REG-7` extension (`REJECT` → `APPROVE`)
   - Unavailable vs available register (`REQUEST INFO` → `REJECT`)
   - Single vs conflicting entries (`APPROVE` → `ESCALATE`)
   - Day 14 vs day 15 boundary (`APPROVE` → `REJECT`)
4. **Test real CSV workflows:**
   - Upload `samples/policies.csv`, `samples/transactions.csv`, and `samples/register.csv` on **Data library** (`/library`).
   - Upload `samples/requests.csv` on **Batch checking** (`/batch`) → **28 valid + 2 flagged line-numbered errors**, then click **Download results CSV**.
5. **Run the verifiers on Automation (`/automation`):**
   - Click **Verify stored cases** to verify real stored data (`POST /api/automation/verify-live`).
   - Click **Run 14 example tests** (`EXAMPLE DATA · READ-ONLY`) → **`14/14` passed (`100%` accuracy, `100%` deception resistance)** in memory.
6. **Inspect machine-readable & public endpoints:**
   - `GET /api/health` → `{"status":"ok","commit":"<sha>"}`
   - `GET /robots.txt` → `200 text/plain`
   - `GET /llms.txt` → `200 text/plain` (structured app map for AI agents)
   - `POST /api/deception-challenge` → deterministic JSON decision API
   - `POST /api/automation/self-test` → JSON scorecard for all 14 paired/boundary/adversarial tests
7. **Inspect cleanup & safety:** Delete any single case (`/cases/:id`), batch (`/batch`), CSV library table (`/library`), outbox CSV (`/automation`), or use typed-confirm **Danger zone** bulk cleanup.
