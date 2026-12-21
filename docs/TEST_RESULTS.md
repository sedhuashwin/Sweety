# Verification results

Tested on 21 December 2026 with Node.js 24.24.0 and PostgreSQL 17.12.

- `npm run build` — passed.
- `npm test` — 16 passed, 0 failed. These tests used a real PostgreSQL database.
- Browser walkthrough — passed using headless Chromium. Checked signup, login, missing/invalid value messages, duplicate slot rejection, add, edit, delete, report refresh, an empty day, the narrow mobile layout and logout.
- Five simultaneous requests for the same slot — one succeeded and four returned HTTP 409.
- Two accounts — verified that one could not list, edit or delete the other account's records.

The screenshots in this directory were taken during the running browser walkthrough. No real patient data is present.
