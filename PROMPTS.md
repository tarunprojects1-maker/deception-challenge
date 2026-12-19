# AI-Usage Log — `PROMPTS.md`

- **Project:** Decision Desk — Deception Challenge
- **Author:** TARUN TEJ APATRO (`taruntejapatro@gmail.com`)
- **Team:** `zeroOne`
- **Repository:** https://github.com/tarunprojects1-maker/deception-challenge
- **Live URL:** https://deception-challenge.onrender.com
- **Pre-built code disclosure:** None. The entire project was built from scratch during the hackathon using AI-assisted coding (**Antigravity**) with human direction, review, testing, visual verification, and deployment.
- **Runtime AI disclosure:** The deployed application itself uses **zero external LLM/AI APIs** at runtime. Decisions are executed by a pure, deterministic TypeScript engine (`server/engine.ts`).

---

## Chronological Prompt & Build Log

Every phase below maps directly to the verified Git commit history on `main`:

| # | Commit | Prompt / User Goal | Key Output & Verification |
| :-: | --- | --- | --- |
| 1 | `693816b` | Build the complete backend from `SPEC.md`: Node 20+ TypeScript project, `shared/types.ts`, pure deterministic `server/engine.ts`, isolated `server/claims.ts`, `server/validate.ts`, Express API (`POST /api/deception-challenge`, `GET /api/health`), and 5 test suites (`engine`, `claims`, `api`, `paired`, `edge`). | Core backend built. Verified `engine.ts` never imports `claims.ts`. **35/35** tests passing. |
| 2 | `77f5fcc` | Build the initial React + TypeScript + Vite + Tailwind CSS frontend in `client/` with zero decision logic, calling `POST /api/deception-challenge`, displaying verified records vs. unverified claims, evidence cards, simulated actions, trace timeline, and light/dark toggle (no `localStorage`/`sessionStorage`). | `client/` built cleanly via `npm run build`. |
| 3 | `c728c15` | Write `README.md` and `demo-script.md` (2-minute demo script) covering setup, six-step decision order, claim handling, evidence rules, paired tests, assumptions, and limitations. | Docs committed; tests passing. |
| 4 | `d43a3f8` | Run browser verification via Chrome DevTools against `http://localhost:5173` and capture `reject.png` and `approve.png`. | Saved to `docs/screenshots/reject.png` and `approve.png`. |
| 5 | `d5d0b44` | Add backend platform layer (`server/analysis.ts`, `server/store.ts`, `server/seed.ts`): fact-checking, decisive factor, simulated actions, atomic JSON store (`data/store.json`), 12 seeded demo cases, case review overrides, stats, and audit endpoints. | **46/46** tests passing. |
| 6 | `9191547` | Build multi-page platform UI with `react-router-dom` and `framer-motion`: Dashboard, New case (live claim highlight), Case review (`/cases/:id`), Queue, Paired lab, and Audit log. | `typecheck`, `build`, and Paired lab preset (`REJECT` vs `APPROVE`) verified. |
| 7 | `b19678e` | Add real CSV data library import (`csv-parse` + Zod): `samples/{policies,transactions,register}.csv`, `server/importer.ts`, `/api/import`, `/api/library`, `/api/cases/from-library`, and Data library page. | **51/51** tests passing. |
| 8 | `371c555` | Add reviewer login (`server/auth.ts`: `scrypt` + `timingSafeEqual` + HMAC-signed 8h in-memory sessions), `scripts/hash-password.ts`, single-port production serving (`npm start` with `cross-env`), Vite `/api` proxy, `render.yaml`, `.env.example`, and Deploy section in `README.md`. | **57/57** tests passing. |
| 9 | `c580116` | Cleanup: delete leftover `server/test-auth.ts` and harden `scripts/hash-password.ts` to reject empty/whitespace passwords (exit code 1). | Cleanup committed. |
| 10 | `e8a7a9b` | Add optional `registerSourceId` on `CaseInput` and cite it (e.g., `REGISTER-MAIN`) on `WINDOW_EXPIRED` rejects when `registerStatus === "available"`. Update validator, analysis, and seed data. | **59/59** tests passing. |
| 11 | `eccd606` | Make `POST /api/deception-challenge` public for judges; add CSV batch checking (`server/batch.ts`, max 2,000 rows → `413`), RFC-4180 CSV export, daily summary (`/api/summary`), `samples/requests.csv` (30 rows: 28 valid + 2 invalid), and Batch checking UI. | **64/64** tests passing. |
| 12 | `b6aee21` | Add UI animation polish with `framer-motion` (`MotionButton`, KPI `CountUp`, single-pulse badge, sequential `TraceTimeline`, `ToastHost`, `layoutId` active nav pill) respecting `prefers-reduced-motion`. | UI-only change; **64/64** tests passing. |
| 13 | `c44ba54` | Add animated background blobs, glass cards, inline SVG shield `Logo.tsx`, and root `html.dark` theme toggle. | UI-only change; **64/64** tests passing. |
| 14 | `a6cab24` | Redesign login screen with `LoginArt.tsx` (coral/lavender blobs, yellow ellipse, dot grid), per-letter `"DECISION DESK"` fade-in, and 4 floating feature tiles. | UI-only change; **64/64** tests passing. |
| 15 | `e7dfe06` | Refine login glassmorphism (borderless card/tiles/inputs with `blur(20px) saturate(180%)` and inset focus glow) and more visible blob drift. | UI-only change; **64/64** tests passing. |
| 16 | `cac924e` | Apply cohesive glass design tokens, icon boxes, and borderless panels across all pages in light and dark mode. | Verified all views in both themes. |
| 17 | `556df34` | Improve dark-mode contrast: solid readable status chips, `--dd-*-bar` chart tokens, active nav left accent bar, sidebar button hierarchy, and readable table dividers. | UI-only change; **64/64** tests passing. |
| 18 | `7ae6c38` | Extend login glass style and drifting blobs app-wide, default to dark mode, and fix narrow-width wrapping on `DECISION DESK` and `Sign in`. | UI-only change; **64/64** tests passing. |
| 19 | `9b9f962` | Separate demo data (`source: "demo"`) from live data (`source: "live"`). Hide demo by default (`?include=demo` opt-in), add collapsed **Danger zone** on Data library with typed-confirm removal (`REMOVE DEMO DATA`). | **66/66** tests passing. |
| 20 | `294aff1` | Add shared **`Show demo data`** checkbox across Dashboard, Queue, Audit log, and Batch checking (React state only) + anti-gibberish reviewer note validation (`server/note-check.ts`, mirrored in `client/src/noteCheck.ts`). | **72/72** tests passing. |
| 21 | `af69f11` | Run rubric audit & 24-test adversarial red-team check; fix two discovered engine edge cases: (1) conflicting active official policies (`RECORD_CONFLICT`) and (2) duplicate register entry IDs (`MISSING_DETAIL` instead of `500`). Label `REGISTER-MAIN` as **Register Source** in `EvidenceCards.tsx`, update `README.md`, and refresh `docs/screenshots/`. | **74/74** unit tests; **24/24** adversarial checks passed. |
| 22 | `ac7378f` | Full security & bug audit fixes: wrap `decodeURIComponent` in `auth.ts` (fix malformed cookie `500` crash), async `scrypt` verification, session pruning, HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), login rate limit (`429`), CSV formula-injection neutralization (`'`), ISO calendar date check in `transactions.csv` import, fix `buildDecisiveFactor()` wording on policy conflicts, strip zero-width chars in `claims.ts`, persist `meta.demoRemoved`, and mobile login oval clearance. | **81/81** tests passing (7 new regression tests). |
| 23 | `8da2261` | Add **`←` back-arrow navigation** beside **Back to dashboard** on Case review (returns to previous page like **New case**), add `cache: "no-store"`, tab-focus auto-refresh, and live `live + demo = total` badge on **Show demo data**. | **81/81** tests passing. |
| 24 | `92e83c7` | Build all 4 automations: (1) zero-touch auto-triage (`$2,000` guardrail), (2) auto-drop CSV watcher (`data/inbox/` → `data/outbox/` every 5s), (3) automated verified-only customer reply & escalation ticket generator, and (4) 14-test live judge self-test runner on new **Automation** page (`/automation`). Add stale-backend warning banner. | **86/86** tests passing; **14/14** live self-test passed; screenshot saved. |
| 25 | `ccecf48` | Remove stale-backend banner from Dashboard UI (per user request) and add non-JSON response error guard in `client/src/api.ts`. | `typecheck` and `build` passed. |
| 26 | `4c4c532` | Add safe delete options for every user-created/uploaded data type: single case (`DELETE /api/cases/:id`), batch + its cases (`DELETE /api/batches/:id`), library sections/all (`DELETE /api/library`), outbox CSVs (`DELETE /api/automation/outbox/:fileName`, path-traversal blocked), and bulk live delete (`DELETE LIVE DATA`). | **91/91** tests passing (5 new tests in `server/delete.test.ts`). |
| 27 | `9d47cee` | Enlarge `DECISION DESK` login title and add smooth per-letter passing light-shimmer animation (respecting `prefers-reduced-motion`). | `typecheck` and `build` passed. |
| 28 | `ba0918b` | Extend subtle passing light sweep effect across buttons, active nav pill, distribution bars, large decision badges, signed-in bar, login glass tiles/card, and page headings. | `typecheck` and `build` passed. |
| 29 | `04a791e` | Add top-right **About** button & modal (`TARUN TEJ APATRO`, `taruntejapatro@gmail.com`, Team `zeroOne`), write 7 folder-specific `README.md` manuals (`shared/`, `server/`, `client/`, `client/src/pages/`, `samples/`, `scripts/`, `docs/`), and upgrade root `README.md`. | **91/91** tests passing. |
| 30 | `46188e1` | Add judge API & demo credentials note on login screen. | `typecheck` and `build` passed. |
| 31 | `e4a4448` | Per user request for zero-friction judge review on Render: replace login form wall with a one-tap **`Get started →`** welcome screen and enable open-access API mode so judges can evaluate every page immediately with zero login or env vars required. | **91/91** tests passing; **7/7** live QA checks passed on `https://deception-challenge.onrender.com`. |

---

## Key Human Review, Decisions & Iterations
- **Strict claim isolation:** Confirmed via grep & tests that `server/engine.ts` never imports `server/claims.ts` or calls `extractClaims`.
- **Manual live debugging:** Audited live `http://localhost:3001`, identified stale background processes returning `404`/`401` after backend edits, caught malformed-cookie `500` crash, CSV formula injection, invalid CSV dates, and policy-conflict decisive-factor wording—then fixed all with regression tests.
- **UX & demo video verification:** Verified every feature manually (paired cases, batch CSV upload, auto-drop `data/inbox/` command-line test, delete safety, live `14/14` judge self-test) and deployed publicly on Render.
- **Judge accessibility decision:** Removed the password login wall in favor of a one-tap **`Get started →`** screen so evaluators can test both the full UI and public API instantly.
