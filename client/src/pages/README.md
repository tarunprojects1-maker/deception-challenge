# `client/src/pages/` — Application Pages Manual

Every page in the Decision Desk interface, its route, and how to use it.

| Page File | Route | Purpose & Key Actions |
| --- | --- | --- |
| `LoginPage.tsx` | *(when logged out)* | Animated `DECISION DESK` light-wave title, 4 floating feature tiles, glass Sign in card, top-right **About** and **Light/Dark mode** buttons. |
| `DashboardPage.tsx` | `/` | Live KPI cards with count-up animation, **Show demo data** toggle with live math badge (`X live` vs `X + 12 = Y`), `% zero-touch` auto-triage strip, **Today's summary** with UTC date picker, decision distribution bar chart, and 8 most recent cases. |
| `NewCasePage.tsx` | `/new` | Create a single case in **Manual** or **Library** mode. Highlights sentences detected as claims via `POST /api/claims` while typing. Submits to `POST /api/cases` or `POST /api/cases/from-library` and passes origin state so the `←` back arrow returns here. |
| `CaseReviewPage.tsx` | `/cases/:id` | Shows `Back to dashboard` + **`←` back arrow**, **Delete case** (inline confirm), status + **`AUTO-CLOSED` / `HUMAN REVIEW`** pill, animated decision badge, decisive factor, claims fact-check table, verified records, evidence cards (`REGISTER-MAIN` labeled **Register Source**), engine trace timeline, simulated actions log, **Automated customer reply** (Copy), **Escalation ticket** (Copy), and **Reviewer override panel** with live note check. |
| `BatchCheckingPage.tsx` | `/batch` | Upload a requests CSV (up to 2,000 rows), view valid/error counts and line-numbered errors, filter results by decision, **Download results CSV**, and open or **Delete** previous batches (inline confirm). |
| `QueuePage.tsx` | `/queue` | Lists cases in `escalated` or `awaiting_info` status for human review, with **Show demo data** toggle and direct open buttons. |
| `PairedLabPage.tsx` | `/lab` | Side-by-side comparison showing the same wording with **one verified fact changed** across 4 presets (demo reject vs verified extension, unavailable vs available register, single vs conflicting entries, day 14 vs day 15 boundary). |
| `AutomationPage.tsx` | `/automation` | Zero-touch auto-triage counts (`$2,000` guardrail), **Auto-drop CSV folder pipeline** (`data/inbox/` → `data/outbox/` 5s watcher status, manual scan button, **Delete** outbox exports), and **Run 14-test self-test** live judge scorecard. |
| `DataLibraryPage.tsx` | `/library` | Upload `policies.csv`, `transactions.csv`, and `register.csv` (all-or-nothing validation with line numbers), **Clear** individual tables or entire library, plus collapsed **Danger zone** to load/remove demo data (`REMOVE DEMO DATA`) or delete all live cases (`DELETE LIVE DATA`). |
| `AuditLogPage.tsx` | `/audit` | Searchable, case-ID-filterable chronological log of case creations, overrides, seeding, batches, auto-drop runs, and deletions. |

## Mistakes to Avoid
- Keep **Show demo data** synced through `useAppContext()` so toggling it updates Dashboard, Queue, Audit log, and Batch checking immediately without reloading.
- Avoid flashing `"Loading..."` spinners on background `dataVersion` refreshes triggered by window focus.
- Always use the **inline confirm** step before calling destructive delete endpoints.
