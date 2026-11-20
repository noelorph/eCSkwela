---
phase: 01-foundation-and-access
plan: 07
status: complete
completed: 2026-11-19
requirements: [FR-AUTH-02, FR-ROLE-04]
---

# Plan 01-07 — Administrator application review

Current administrator sessions at aal2 use the existing bounded review DTO and atomic immutable decision RPC. The pending collection uses a desktop table and labelled mobile cards. Confirmation dialogs name the applicant and requested role, support keyboard interaction, and prevent duplicate or cancelled submission while saving. The success banner reads the recorded decision through the guarded detail RPC. A stale submission returns to the read-only detail, preserves the recorded status, and explains that no changes were made.

The accepted review RPC supplies the recorded status but no applicant-facing reason. The detail uses only those existing safe fields. Plan 01-12's broader UI contract review tracks this mismatch.

## Verification

- Application-decision validation and the hosted two-administrator race passed. Aal1, ordinary applicant, and revoked calls were denied. The race returned one applied result and one immutable recorded result. A scoped read-only hosted query confirmed one matching private audit event for one application.
- Both Chromium admin specs passed. They covered the stale two-tab review, URL-driven false-confirmation denial, narrow card breakpoint, keyboard/dialog behaviour, reason validation, and removal of decided items.
- Lint, typecheck, and the Webpack build passed. Review fixture identities were removed through guarded cleanup. The append-only audit event remains according to the existing audit policy.
