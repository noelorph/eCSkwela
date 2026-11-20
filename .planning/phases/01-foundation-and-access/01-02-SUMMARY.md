---
phase: 01-foundation-and-access
plan: 02
status: complete
completed: 2026-11-19
---

# Plan 01-02 — Foundation schema and access tests

The CLI created `20261119035003_foundation_access.sql`. The foundation defines the profile, application, current access, and private audit records. It enforces ownership, live sessions, and administrator MFA for review, and performs decisions and trusted administrator assignments atomically.

## Recovered pre-migration evidence

The original execution log, session `01a1f1df-5736-73d2-90a8-f0e2388ea284`, records expected failures on 2026-11-19 at 03:48:20 UTC for missing `public.profiles` and at 03:48:59 UTC for missing `public.account_applications`, both with `PGRST205`. The combined pre-push check failed on the missing tables again before the approval checkpoint. The original failing suite covered the schema baseline. Later tests and hosted checks supplied expanded edge-case evidence.

## Edge evidence

| Plan edge | Verification |
| --- | --- |
| FR-AUTH-01 concurrency | `foundation-schema.test.ts` verifies one profile and one pending application after simultaneous confirmation and denies a later replay. A follow-up run observed both in-flight provider exchanges returning sessions, so provider-level exclusion of simultaneous replay remains open under Plan 01-05. |
| FR-AUTH-02 concurrency | `profile-access.spec.ts` races approval and the applicant's access read. The read observes only pending denial or the committed student role. |
| FR-AUTH-03 concurrency | `admin-provisioning.test.ts` races two owner commands. The hosted audit check found one assignment per fixture profile. |
| FR-AUTH-04 adjacency | `access-boundaries.test.ts` confirms a revoked session cannot refresh. The hosted and Chromium status checks verified denial on the next operation after suspension or deactivation. |
| FR-AUTH-04 empty | Hosted tests covered a verified identity without an access row. Read-only database checks with an actual fixture session confirmed missing subject or session claims return no role, route state, or profile row. |
| FR-AUTH-04 ordering | `revoke-session.test.ts` confirms cookie writes happen only after remote revocation and a subsequent denial. Failed or unconfirmed revocation keeps cookies intact. The hosted browser journey confirms a successful sign-out preserves the other independent session. |
| FR-AUTH-04 concurrency | `access-boundaries.test.ts` races revocation with a JWT-authenticated read and checks the next operation returns no protected row. |
| FR-ROLE-04 adjacency | The approved student cannot open professor or administrator operations. A password-only administrator cannot read or decide applications. Hosted suspension and deactivation deny reads and writes without waiting for a fresh login. |
| FR-ROLE-04 empty | The no-access fixture and missing-claim database checks fail closed. The live foundation schema constrains approval and account status to non-null values and requires an assigned role for approval. |
| FR-ROLE-04 ordering | Ordinary-client ownership tests deny cross-owner reads and writes. The browser race denies administrator queries and writes before MFA and permits a decision only afterward. The matching private audit count contains only the applied decision. |
| FR-ROLE-04 idempotency | A conflicting rejection retry returns the already recorded approval. The matching hosted audit count contains one approval and no rejection. |
| FR-ROLE-04 concurrency | Two administrator clients get the same recorded decision and exactly one `applied: true`. Hosted audit inspection confirmed one event for the target. |

The latest hosted suite passed all seven tests. No migration was reapplied. Full Phase 01 UI, SMTP delivery, and MFA recovery acceptance are tracked by their own plans.
