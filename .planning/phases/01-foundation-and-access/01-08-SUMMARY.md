---
phase: 01-foundation-and-access
plan: 08
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-05]
---

# Plan 01-08 — Password recovery

The callback validates the recovery link with Supabase before the reset form opens. Recovery uses an isolated server-side Auth client with a short-lived HttpOnly reference. The server rechecks the session before rendering the form and before accepting a submission. The form is bound to its own recovery context, and an atomic claim permits one password replacement. Success clears the reference and returns to sign-in with a confirmation.

The recovery context is held in the prototype's single Next.js process for up to ten minutes, bounded by the provider's session expiry. A process restart invalidates pending forms and requires users to request a fresh link. The flow has no migration dependency.

## Verification

Verified against the working tree based on `be2b2c0` with Node.js 24.22.1, Next.js 16.4.6, Playwright 1.65.0, and Chromium 159.0.8154.6.

- All 43 unit tests passed, including identical reset-request feedback for known, unknown, rate-limited, and unavailable provider results. Recovery tests covered stale form binding and the expiry deadline.
- Both hosted `password-recovery.test.ts` tests passed on `eCSkwela-test`. Run-owned fixtures verified one recovery exchange and one replacement under parallel requests, rejection after revocation, old-password failure, and unchanged pending access. The fixtures were removed by the scoped cleanup helper.
- The Chromium recovery journey passed with a guarded provider-generated fixture. It verified that invalid and used links reach the fresh-link screen before password fields appear, valid forms survive reload, no sign-in session cookie is created by recovery, and the new password signs in. Two profile and authenticator regression checks also passed. The browser checks built the app with Webpack because the local environment denied Turbopack's worker port.

The recovery-context deadline was tested with simulated expiry. The hosted run exercised invalid and previously used links, with provider email-token expiry still unverified. Live email delivery and verification of the actual delivered links remain in Plan 01-09 and OI-003.
