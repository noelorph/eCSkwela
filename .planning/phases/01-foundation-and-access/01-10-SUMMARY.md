---
phase: 01-foundation-and-access
plan: 10
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-05, FR-AUTH-06]
---

# Plan 01-10 — Account settings and current-device sign-out

The settings page keeps the full-name form, read-only account facts, and separate password form together as required by D-20. Password validation exposes adjacent field messages and focusable feedback. Session expiry discards input, explains the discarded name draft, and reloads the saved name after sign-in. Only a non-personal dirty indicator is stored in the tab. Passwords are never stored as drafts.

The first hosted run found that Supabase accepted an incorrect current password with password enforcement disabled. The owner approved enabling the existing provider setting in eCSkwela-test. The rerun rejected an incorrect password, accepted a correct change, and preserved password recovery. The deployment environment needs the equivalent provider setting before relying on the same enforcement there.

## Verification

- The guarded hosted integration check exercised denied pending access, field validation, wrong/current password enforcement, unchanged profile and role facts, forced provider failure followed by successful retry, deferred cookie writes, revoked-token denial, and another live session remaining active.
- Both hosted recovery regressions passed after the settings change. The earlier browser run passed the dedicated account-session journey and both profile/access tests. Chromium showed the saved name after expiry, the discarded-edit message, empty password fields, keyboard menu operation, linked field feedback, password change, and next-request denial after sign-out.
- Lint, typecheck, and the Webpack build passed. Fixture identities were removed. The general unclassified FR-AUTH-06 edge remains for acceptance review.
