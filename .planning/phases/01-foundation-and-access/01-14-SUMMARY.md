---
phase: 01-foundation-and-access
plan: 14
status: complete
completed: 2026-11-19
---

# Plan 01-14 — Applicant status and authorised continuation

The owner-only status surface shows the requested role, current status, and applicant-safe reason or fallback. Manual refresh retains the last confirmed status while pending. Approval shows Continue to the current authorised role. A later sign-in independently routes to the currently assigned home.

The owner approved migrations `20261119062939` and `20261119065011` separately for `eCSkwela-test` (`hoshihrcjuklyyhacktd`). The latter was the only pending migration in the dry run and was recorded exactly once. Live grants deny ordinary reads of reviewer identity and timestamp while retaining reads of status. Generated public types matched the working tree byte for byte.

- `applicant-status.test.ts` exercised anonymous and cross-owner denial, both protected reviewer columns, safe applicant reads, immutable decision retries, legacy reason fallback, and continued administrator review through its authorised RPC.
- All 10 hosted integration tests passed on rerun. The original run observed two concurrent provider confirmation exchanges returning sessions. Application provisioning still produced one record set and later replay was denied. This separate Plan 01-05 provider edge remains open.
- Six Chromium checks passed for registration, applicant access, and admin review. The final targeted journey passed keyboard activation of Continue, narrow and 200% CSS content reflow for the rejected card, and next sign-in to the assigned student or professor home.
