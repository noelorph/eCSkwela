---
phase: 01-foundation-and-access
status: passed
verified: 2026-11-21
source_commit: 897a7344b02c20e39e1117675cc4f6aae4b9ce52
owner_review: approved
---

# Phase 1 verification

**Goal** Applicants and approved users can securely access their permitted account and profile workflows.

| Roadmap criterion | Evidence | Requirements |
| --- | --- | --- |
| Registration, identity confirmation, and application status | Registration validates the requested role. Confirmation provisions the pending application. The applicant can read its status after password sign-in. The suites cover both the callback and the status boundary. | FR-AUTH-01, FR-AUTH-02 |
| Trusted administrator provisioning, TOTP, and review | Hosted checks exercise attributed provision, denial of unauthorised assignments, and a concurrent decision. Chromium exercises the bound factor and review dialogs. | FR-AUTH-02, FR-AUTH-03, FR-AUTH-04 |
| Current state and role routing | Hosted and Chromium tests cover approved roles, invalid or unconfirmed credentials, pending or rejected status, next-request denial, and administrator MFA. | FR-AUTH-04 |
| Password recovery and change | Hosted recovery tests cover one exchange, one replacement, revoked authorisation, and password sign-in. Browser tests exercise recovery and account settings through the application. | FR-AUTH-05 |
| Permitted profile edits and device sign-out | Hosted and browser tests cover profile persistence, other-owner denial, unchanged authority, revocation of the current session, and preservation of a separate session. | FR-ROLE-04, FR-AUTH-06 |

## Evidence and scope

- The owner approved Phase 1 after review on November 21, 2026. [Review decision](01-12-UI-EVIDENCE.md#human-review)
- Lint, TypeScript, the Webpack production build, 97 unit tests, 19 hosted integration cases across runs, and 45 routine Chromium cases passed on the redesigned branch. The isolated suites used disposable fixtures, including a registered test operator. [Recorded test runs](01-12-UI-EVIDENCE.md#redesigned-branch)
- The hosted test ledger matched all 13 Phase 1 migrations. A read-only catalog query also verified every required table, recovery and session function, and the confirmed-user trigger on the test target. The generic GSD drift detector used plan file patterns and did not recognise the existing remote migration history. The live ledger and catalog establish the test target state. [Recorded schema checks](01-12-UI-EVIDENCE.md#redesigned-branch)
- The code review records the palette and resend-timing differences from the original Phase 1 UI contract. [Review findings](01-REVIEW.md)
- Plan 01-09 provides earlier real-mail evidence on `eCSkwela-test`. The demo release workflow passed at `7728314` before the redesigned release. The owner's NO-GO keeps administrator factor reset unavailable under OI-004. [Live email run](01-09-SUMMARY.md) · [Earlier release run](https://github.com/noelorph/eCSkwela/actions/runs/44887584803) · [Recovery decision](../../../OPEN_ITEMS.md#oi-004)
- The November 26 review confirmed a later successful demo release run for the redesigned Phase 1 source at `eb1f2bd` on November 21 UTC. Current checkout verification for release, actual demo mail, shared error and request-reference coverage, and full accessibility acceptance remain tracked under OI-003, OI-015, OI-024, and OI-029. [Redesigned release run](https://github.com/noelorph/eCSkwela/actions/runs/44923017658) · [Open items](../../../OPEN_ITEMS.md)
