---
phase: 01-foundation-and-access
plan: 09
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-01, FR-AUTH-05]
---

# Plan 01-09 — Live Auth email delivery

The owner confirmed the no-cost Resend SMTP setup and authorized one mailbox for signup, resend, and reset on `eCSkwela-test` (`hoshihrcjuklyyhacktd`). Resend listed `auth.ecskwela.xyz` as verified and enabled for sending. All three messages were observed in the authorized Gmail mailbox from `no-reply@auth.ecskwela.xyz`, within the free allocation.

The first live checks received Supabase's default verification links. With separate owner approval, the hosted signup and password-reset templates were updated to use the existing test Site URL with the app's `/auth/confirm` and `/auth/recovery` routes. The immediate rerun still received the default links. A later run after the template refresh opened the links as received at `http://localhost:3000`. The project guard checked the hosted test reference before fixture and ordinary-client operations.

## Verification

- Signup produced one email. Chromium showed the provider-supplied resend countdown, disabled the control during the countdown, and submitted one resend when it became available.
- The delivered signup email had the app confirmation callback. Chromium redeemed the delivered resend link for that signup, verified the run-owned identity, and denied a replay in a fresh context. Sign-in access remained pending.
- The delivered recovery link opened the reset form, one password replacement succeeded, and a fresh context denied replay. The old password failed and the new password signed in to the same pending account. The reset request showed the same response before signup and after confirmation.
- The temporary Auth identity was removed and its absence verified. The mailbox relay kept the links in memory and browser traces, screenshots, and video were disabled for the live spec.
- All 48 unit tests passed, including the 14 test-target guard cases. Three targeted hosted integration tests passed. Lint, typecheck, and the final Chromium live email test passed. The application was built with Webpack because Turbopack could not bind its local worker port. Verification used the working tree based on `be2b2c0`, Node 24.22.1, npm 11.19.1, and Playwright 1.65.0.

## Reproduction

Run the hosted integration spec with the isolated test environment. For the live Chromium spec, set `ECSKWELA_SMTP_TEST_EMAIL` to the explicitly authorized address and `ECSKWELA_SMTP_MAILBOX_SOCKET` to a socket path in a mode-0700 temporary directory. Run only `tests/e2e/email-delivery.spec.ts` in Chromium. The spec starts the relay and uses the configured test Site URL. A mailbox reader must poll the authorized mailbox for new messages and POST each message ID, From address, To address, and exact delivered link to the private socket as JSON fields `id`, `from`, `to`, and `href`. The live run used the connected Gmail reader.

In the passing Gmail run, signup and resend were classified as Spam. Gmail placed password recovery in the Inbox. This verifies receipt for the observed mailbox and records the folder placement separately.
