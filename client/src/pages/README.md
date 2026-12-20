# `client/src/pages/` — Application Pages Manual

Every page in the Decision Desk interface, its route, and how to use it.

| Page File | Route | Purpose & Key Actions |
| --- | --- | --- |
| `LoginPage.tsx` | *(welcome screen)* | Animated `DECISION DESK` light-wave title, 4 floating feature tiles, one-tap **`Get started →`** button (open-access mode, no password required), top-right **About** and **Light/Dark mode** buttons. |
| `DashboardPage.tsx` | `/` | Live KPI cards with count-up animation, the single global **`Show demo data`** toggle with live math badge (`X live` vs `X + 12 = Y`), `% zero-touch` auto-triage strip, **Today's summary** with UTC date picker, decision distribution bar chart, and 8 most recent cases. |
| `NewCasePage.tsx` | `/new` | Defaults to blank **From data library** mode (also supports **Manual** JSON, **Load demo values**, and **Clear**). Highlights sentences detected as claims via `POST /api/claims` while typing. Passes origin state so the `←` back arrow returns here. |
| `CaseReviewPage.tsx` | `/cases/:id` | Shows `Back to dashboard` + **`←` back arrow**, **Delete case** (inline confirm), status + **`AUTO-CLOSED` / `HUMAN REVIEW`** pill, animated decision badge, decisive factor, claims fact-check table, verified records, evidence cards (`REGISTER-MAIN` labeled **Register Source**), engine trace timeline, simulated actions log, **Automated customer reply** (Copy), **Escalation ticket** (Copy), and **Reviewer override panel** with live note check. |
| `BatchCheckingPage.tsx` | `/batch` | Upload a requests CSV (up to 2,000 rows), view valid/error counts and line-numbered errors, filter results by decision, **Download results CSV**, and open or **Delete** previous batches (inline confirm). |
| `QueuePage.tsx` | `/queue` | Lists cases in `escalated` or `awaiting_info` status for human review (automatically respects the **Dashboard** `Show demo data` toggle), with direct open buttons. |
| `PairedLabPage.tsx` | `/lab` | Side-by-side comparison showing identical wording with **one verified fact changed**. Automatically builds live pairs from uploaded **Data library** CSVs when `Show demo data` is OFF, or runs all 4 built-in presets when `Show demo data` is ON from **Dashboard**. |
| `AutomationPage.tsx` | `/automation` | Zero-touch auto-triage counts (`$2,000` guardrail), **Auto-drop CSV folder pipeline** (`data/inbox/` → `data/outbox/` 5s watcher status, manual scan button, **Delete** outbox exports), **Verify my real stored cases** (`POST /api/automation/verify-live`), and **Built-in example scenarios (14 reference tests)** clearly labeled **`EXAMPLE DATA · READ-ONLY`**. |
| `DataLibraryPage.tsx` | `/library` | Upload `policies.csv`, `transactions.csv`, and `register.csv` (all-or-nothing validation with line numbers). Both uploading and clearing **automatically re-evaluate all live cases** and show a live toast count. Includes collapsed **Danger zone** to load/remove demo data (`REMOVE DEMO DATA`) or delete all live cases (`DELETE LIVE DATA`). |
| `AuditLogPage.tsx` | `/audit` | Searchable, case-ID-filterable chronological log of case creations, overrides, seeding, batches, auto-drop runs, and deletions. Respects the **Dashboard** `Show demo data` toggle. |

## Mistakes to Avoid
- Keep the **`Show demo data`** checkbox **only on Dashboard** (`DashboardPage.tsx`); all other pages automatically read `includeDemo` from `useAppContext()` so there is one single source of truth.
- Never confuse the **Example data · read-only** 14 reference tests on `/automation` with real stored user cases—use **Verify stored cases** to check real data.
- Avoid flashing `"Loading..."` spinners on background `dataVersion` refreshes triggered by window focus.
- Always use the **inline confirm** step before calling destructive delete endpoints.
