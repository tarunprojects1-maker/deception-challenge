# `samples/` — Sample CSV Data Files

Ready-to-upload CSV files for testing **Data library**, **Batch checking**, and the **Auto-drop CSV folder pipeline** (`data/inbox/` → `data/outbox/`).

## Files & Exact Headers

| File | Rows | Exact Header | Purpose |
| --- | :-: | --- | --- |
| `policies.csv` | 5 | `id,windowDays,status,authority` | Includes active official `POL-RET-14` (`14` days), draft policies (`POL-RET-30`, `POL-HOL-21`), and superseded policies (`POL-RET-10`, `POL-VIP-45`). |
| `transactions.csv` | 20 | `id,purchaseDate,amount` | `TX-1001` through `TX-1020` across different purchase dates and amounts (including amounts above and below the `$2,000` auto-approval guardrail). |
| `register.csv` | 6 | `id,transactionId,extensionDays,status` | Verified extensions including `REG-7` for `TX-1001` (`+7` days) and conflicting entries `REG-1004-A` (`0`) vs `REG-1004-B` (`7`) for `TX-1004`. |
| `requests.csv` | 30 | `caseId,requestDate,transactionId,customerMessage,registerStatus` | **28 valid** rows covering `approve`, `reject`, `escalate`, and `request_info` (blank `transactionId`, unknown `TX-9999`), plus **2 deliberately invalid** rows (bad date, missing `caseId`) to demonstrate line-numbered error reporting. |

## How to Use
1. Open **Data library** (`/library`) and upload `policies.csv`, `transactions.csv`, and `register.csv`.
2. Open **Batch checking** (`/batch`) and upload `requests.csv` → click run → inspect 28 valid + 2 errors → click **Download results CSV**.
3. Or test zero-click automation in PowerShell:
   ```powershell
   Copy-Item "E:\deception-challenge\samples\requests.csv" "E:\deception-challenge\data\inbox\video-requests.csv"
   ```

## Mistakes to Avoid
- **Do not** upload `requests.csv` before uploading the 3 Data library CSVs, or valid transactions (`TX-1001`, `TX-1002`, `TX-1004`) won't exist in `data/library.json` and will return `MISSING_DETAIL`.
- **Do not** alter column names or column order — headers must match verbatim.
- **Do not** duplicate IDs inside any CSV file; duplicates are rejected as validation errors instead of silently overwriting.
