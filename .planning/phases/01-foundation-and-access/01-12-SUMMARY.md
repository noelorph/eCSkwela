---
phase: 01-foundation-and-access
plan: 12
status: complete
completed: 2026-11-21
requirements: [FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-04, FR-AUTH-05, FR-AUTH-06, FR-ROLE-04]
---

# Plan 01-12 — Access UI and cross-role verification

The Phase 1 account screens use shared layout, form, and feedback styles. The browser suites cover the public flows, applicant status, approved member settings, administrator MFA and application review, and a cross-role journey against the isolated hosted database. The [UI evidence](01-12-UI-EVIDENCE.md) maps 132 applicable state and surface pairs and four collection dismissals to the relevant suites.

The project owner reported reviewing Phase 1 and approved it on November 21, 2026. This resolves the Task 2 human-review checkpoint. The [code review](01-REVIEW.md) records where the reviewed palette and browser-managed resend countdown differ from the original UI contract. [Owner approval](01-12-UI-EVIDENCE.md#human-review)

## Verification

- The November 19 run passed lint, TypeScript, 48 unit tests, 16 hosted integration tests, and 37 routine Chromium cases across the full run and targeted reruns. The scope includes keyboard and focus, reflow, zoom, axe, protected role routing, persisted profile changes, and scoped fixture cleanup. [Recorded browser coverage](01-12-UI-EVIDENCE.md#verification)
- The redesigned branch was checked at `897a7344b02c20e39e1117675cc4f6aae4b9ce52`. The current run and the checks against all 13 migrations in the isolated hosted ledger are recorded with their source commit. [Redesigned-branch evidence](01-12-UI-EVIDENCE.md#redesigned-branch)
- Plan 01-09 records receipt and use of real test-project Auth email. The [phase verification](01-VERIFICATION.md#evidence-and-scope) records the later redesigned release gate and remaining demo mail and release checks. Plan 01-11 records the owner's NO-GO for administrator factor reset. [Live email evidence](01-09-SUMMARY.md) · [Factor recovery decision](01-11-SUMMARY.md)
