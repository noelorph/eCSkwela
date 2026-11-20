---
phase: 01-foundation-and-access
plan: 15
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-04]
---

# Plan 01-15 — Administrator TOTP

The current verified administrator session routes to guided setup or a separate challenge based on Auth-owned factors. The action verifies the live account and session, selects only the current identity's factor, creates a provider challenge and validates its ID, and commits upgraded cookies after a fresh administrator-access check. Setup offers a QR code, a selectable manual key, clipboard feedback, one labelled code input, and Continue after verification. Recovery help explains the in-person identity check and confirmed session revocation. Factor reset is unavailable under Plan 01-11's recorded NO-GO.

## Verification

- Hosted integration passed for the current administrator, a separate session, ordinary users, invalid and mismatched verification, completed enrollment, revoked access, and direct database boundaries.
- The dedicated Chromium spec passed. It covered unauthenticated and wrong-step requests, guarded Continue, and removal of the setup key from the visible page after verification. The integrated access journey also passed through the new MFA flow.
- The broader administrator UI spec passed its setup, challenge, and recovery-help steps and reported a separate mobile queue breakpoint failure in E17. That queue is owned by Plan 01-07.
- Lint and typecheck passed. Chromium used the existing Webpack fallback because Turbopack could not bind a worker port. Fixture users were scoped by run and cleaned up.
