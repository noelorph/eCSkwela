---
phase: 01-foundation-and-access
plan: 06
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-04]
---

# Plan 01-06 — Role-aware sign-in and current access

Sign-in commits browser session cookies only after a fresh identity check and an authorised destination from Supabase. Invalid credentials and missing application access return the same error. Pending and rejected applicants reach their own status page. Approved students and professors reach their current role home, and an administrator at `aal1` goes through `/mfa` before opening administrator features.

The role homes and profile check current access on every request. When Auth can still verify the identity but the database returns no usable session or access record, the page sends the caller to sign-in, explains that the session is unavailable, and focuses the heading. The restricted page offers password recovery and sign-out.

## Verification

- Lint, type checking, and 48 unit tests passed. The new tests cover malformed credentials, generic errors, server-owned routing, and deferred cookies.
- Five Vitest integration tests passed on `eCSkwela-test` (`hoshihrcjuklyyhacktd`, Postgres 17.12). The new hosted suite checked pending, rejected, missing access, approved student and professor routing, administrator `aal1` denial and `aal2` access, and revocation. The existing profile and applicant tests passed alongside it.
- Four Chromium tests passed against the verified Webpack production build, including the cross-role journey, profile tracer, and authenticator flow. A separate live browser and ordinary-client check verified suspension, deactivation, a role change during an existing `aal2` session, and a database session that expired while Auth still accepted the identity. The expired session returned to sign-in with heading focus. Scoped cleanup left zero fixture identities, sessions, profiles, applications, or access rows.
- Verification used Node 24.22.1, Next.js 16.4.6, Vitest 4.1.12, and Playwright 1.65.0 Chromium from workspace base `be2b2c05202b74a2b6ab952a2b7c4aed181be696` plus the working-tree changes.

The default Turbopack build could not bind a local worker port. The Webpack fallback built and ran the focused flows. Its missing Tailwind utilities prevented the separate admin mobile queue layout check. One intermediate standalone build inherited the demo Auth configuration. That run issued rejected fixture sign-in and recovery requests to demo Auth. The test helper created and cleaned up fixtures on `eCSkwela-test`. The final build used the test environment explicitly and its compiled Auth endpoint was checked before either browser run.

Plan 01-15 owns the full TOTP enrollment and challenge contract. Plan 01-12 owns remaining UI acceptance. Verified-domain delivery remains under Plan 01-09 and OI-003.
