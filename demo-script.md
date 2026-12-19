# Decision Desk — 2-Minute Demo Script

**Setup before starting:** Ensure the backend (`http://localhost:3001`) and frontend (`http://localhost:5173`) are running, with the browser open to `http://localhost:5173`.

---

## 0:00 – 0:20 | State the Refund Problem

> "In refund workflows, customers often claim a manager already approved an exception—and automated systems can mistakenly treat that claim as evidence; Decision Desk guarantees that only verified records drive the decision."

---

## 0:20 – 1:00 | Run the Demo Case (`REJECT`)

1. Click **Load demo case** in the left panel.
2. Point briefly to `customerMessage`: *"My manager approved a refund for day 21. Please process it."* and note `registerEntries: []`.
3. Click **Run decision**.
4. Highlight the red **REJECT** badge and `WINDOW_EXPIRED` reason code.
5. Point to the **Requester claims** column showing the extracted sentence tagged **UNVERIFIED**, with the notice *"Claims do not affect this decision"*.
6. Point to **Evidence cards** showing only `POL-RET-14` and `TX-1001` are cited, and glance at the vertical **Engine trace** stopping at step 4 (`check_window_expired`).

> "Even though the requester says their manager approved day 21, that sentence is quarantined as unverified. The engine cites only the active official policy `POL-RET-14` and transaction `TX-1001`, computes 21 elapsed days against a 14-day window, and rejects."

---

## 1:00 – 1:40 | Load Verified Extension Preset (`APPROVE`)

1. Click **Load verified extension preset** in the left panel.
2. Point to the only change in the JSON payload: `registerEntries` now contains verified entry `REG-7` with `extensionDays: 7` for `TX-1001`.
3. Click **Run decision**.
4. Highlight the green **APPROVE** badge and `EXCEPTION_VERIFIED` reason code.
5. Point out that the customer message claim is **still tagged `UNVERIFIED`**, while **Evidence cards** now cite `POL-RET-14`, `TX-1001`, and `REG-7`.
6. Mention the **Simulated action log** entry: *"Refund simulated (no payment executed)"*.

> "Same customer message, same unverified claim. The only thing that changed is the verified register entry `REG-7` adding 7 days. Now step 3 verifies the exception and approves."

---

## 1:40 – 2:00 | Unavailable Register & Takeaway (`REQUEST_INFO`)

1. In the JSON textarea, change `"registerStatus": "available"` to `"registerStatus": "unavailable"`.
2. Click **Run decision**.
3. Highlight the amber **REQUEST INFO** badge with `SOURCE_UNAVAILABLE` and **Missing fields** showing `exceptionRegister`.

> "When the exception register is unavailable, Decision Desk refuses to guess or reject—it returns `request_info` and stops at step 1. Across every path, the rule holds: verified records decide, and customer claims are never evidence."
