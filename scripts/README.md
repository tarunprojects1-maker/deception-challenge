# `scripts/` — Utility Scripts

One-off helper scripts run locally via `npm run` scripts.

## Files
- `hash-password.ts`
  - Generates a salted **`scrypt`** hash formatted as `<saltHex>:<derivedKeyHex>` using `hashPassword()` from `server/auth.ts`.
  - Used to populate the **`REVIEWER_PASSWORD_HASH`** environment variable (locally and on Render) so plaintext passwords are never stored in code or config.
  - Rejects empty or whitespace-only passwords with exit code `1`.

## Usage
```bash
npm run hash-password
```
Or pass the password as an argument (avoid saving passwords in shell history for production):
```bash
npx tsx scripts/hash-password.ts "your-strong-password"
```

## Mistakes to Avoid
- **Do not** commit generated hashes or secrets to Git — keep them only in local environment variables or Render's encrypted environment settings.
- **Do not** pass an empty/whitespace password; the script intentionally exits with code `1`.
- **Do not** set `REVIEWER_PASSWORD_HASH` to a plaintext password; `verifyPassword()` expects `saltHex:derivedHex`.
