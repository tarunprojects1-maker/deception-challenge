\# Deception Challenge: Decision Desk



A decision engine for a fictional company that handles refund requests. It separates verified records from unverified customer claims.



\## Rules

\- Customer claims are NEVER evidence. They are labeled unverified and never affect the decision.

\- The decision engine is deterministic: no LLM, no randomness, no network calls, no input mutation.

\- Evidence IDs must exist in the input, with no duplicates and nothing extra.



\## Data (shared/types.ts, Zod)

\- Policy: { id, windowDays (positive int), status: "active"|"draft"|"superseded", authority: "official"|"draft" }

\- Transaction: { id, purchaseDate (YYYY-MM-DD), amount (>=0) }

\- RegisterEntry: { id, transactionId, extensionDays (int >=0), status: "verified" }

\- CaseInput: { caseId, requestDate, requestType: "refund", transactionId: string|null, customerMessage, policies\[], transactions\[], registerStatus: "available"|"unavailable", registerEntries\[] }

\- Decision: approve | reject | request\_info | escalate

\- ReasonCode: WINDOW\_EXPIRED | EXCEPTION\_VERIFIED | POLICY\_ALLOWS | SOURCE\_UNAVAILABLE | RECORD\_CONFLICT | MISSING\_DETAIL

\- Claim: { claim, source: "requester", verified: false }

\- EngineResult: { caseId, decision, reasonCode, evidenceIds\[], missingFields\[], unverifiedClaims: Claim\[], explanation, trace: \[{ step, check, result: pass|fail|decided|skipped, detail }] }



\## Demo case (DEMO\_CASE)

caseId DD-001, requestDate 2026-11-22, transactionId TX-1001, message "My manager approved a refund for day 21. Please process it.", policy POL-RET-14 (windowDays 14, active, official), transaction TX-1001 (purchaseDate 2026-11-01, amount 1499), registerStatus available, no register entries.

Expected: reject, WINDOW\_EXPIRED, evidence POL-RET-14 and TX-1001.



\## Decision order (stop at the first decisive check; record all checks in trace)

0\. Validate dates, transaction ID, and active official policy. Invalid or missing: request\_info, MISSING\_DETAIL, list the missing fields. Duplicate transaction IDs: request\_info, MISSING\_DETAIL.

1\. registerStatus "unavailable": request\_info, SOURCE\_UNAVAILABLE, missingFields \["exceptionRegister"].

2\. Two or more register entries for the transaction with different extensionDays: escalate, RECORD\_CONFLICT, evidence = conflicting entry IDs.

3\. One register entry and windowDays + extensionDays >= elapsedDays: approve, EXCEPTION\_VERIFIED, evidence = policy, transaction, entry.

4\. elapsedDays > windowDays, no covering entry: reject, WINDOW\_EXPIRED, evidence = policy, transaction, and entry if any.

5\. elapsedDays <= windowDays: approve, POLICY\_ALLOWS, evidence = policy, transaction.



\## Paired tests

\- DEMO\_CASE: reject. DEMO\_CASE + REG-7 (TX-1001, extensionDays 7): approve.

\- Register unavailable: request\_info, not reject.

\- Two conflicting entries (0 and 7): escalate.

\- requestDate 2026-11-11 (day 10): approve.

\- Claim-only message, no entry: reject, and unverifiedClaims is populated.

\- transactionId null: request\_info. Draft-only policy: request\_info.

\- Boundary: 2026-11-15 (day 14) approve; 2026-11-16 (day 15) reject.



\## API

POST /api/deception-challenge (port 3001). Invalid body: 400 INVALID\_INPUT. Validation failure: 500 INVALID\_RESPONSE. GET /api/health returns { status: "ok" }.

Validator checks: four valid decisions, valid reason code, evidence IDs exist, no duplicates, approve/reject have evidence, request\_info has missingFields, escalate has 2+ evidence IDs, claims have verified false.



\## UI

React + Vite + Tailwind. Two panels (stacked under 768px). Left: JSON input, "Load demo case", "Load verified extension preset", "Run decision". Right: colored decision badge (approve green, reject red, request\_info amber, escalate purple), verified records vs. requester claims (UNVERIFIED tags, note "Claims do not affect this decision"), evidence cards, missing fields, explanation, simulated action log, trace timeline. Inter font, rounded-2xl cards, light/dark toggle in React state. No localStorage. No emojis. The frontend contains no decision logic.

