---
phase: 01-foundation-and-access
plan: 05
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-01]
---

# Plan 01-05 — Registration and email confirmation

Registration accepts student and professor applications. The confirmation callback reserves each link in the single Next.js process before contacting Supabase Auth and writes session cookies only after successful verification. Concurrent requests for the same link receive one verified redirect and one invalid-link redirect. A later replay is denied by Supabase. Confirmation preserves the pending application and grants no approved role.

The resend control disables submission and displays a countdown when Supabase supplies a retry duration. Responses without a duration receive a generic status. The provider still enforces the resend limit.

## Verification

- Lint, type checking, and 44 unit tests passed. A deferred provider response verified that overlapping callback requests made exactly one in-flight exchange and committed one session. Unit tests checked that resend respects the duration supplied by the provider.
- Four hosted foundation and access tests passed on `eCSkwela-test`. The Chromium registration journey used a disposable provider-generated fixture and verified the concurrent application callback, cookie isolation, later replay denial, one profile, and one pending application. Four registration and two profile/MFA Chromium checks passed with the Webpack test build.
- Six additional Chromium checks passed for keyboard focus, 320px reflow, 200% content zoom, and partially filled registration and confirmation forms.

The confirmation guard covers the prototype's single-process application callback. Direct Supabase verification and requests routed to different application instances are outside that guard. Live delivery and resend acceptance remain under Plan 01-09 and OI-003.
