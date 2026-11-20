---
phase: 01-foundation-and-access
plan: 04
status: complete
completed: 2026-11-19
---

# Plan 01-04 — Approved owner profile

The server checks current access before loading the profile and before saving an allowlisted full-name change through the ordinary client's RLS policy. The response carries the saved name, a safe validation or authorization result, or a reference for an unexpected error.

- Unit tests covered invalid names before database access, the bounded write and response, denied access, and errors without backend detail.
- Hosted `profile-access.test.ts` verified pending role denial, approval through an MFA administrator, an owner-only persisted change, cross-owner write denial, and read and write denial for the original token after revocation.
- Three Chromium checks passed in one invocation. The profile tracer verified sign-in, editing, validation, explicit discard, persistence after reload, password draft disposal, cross-owner denial, and revoked-session sign-in recovery. A temporary companion harness used a run-owned test fixture to verify both suspended and deactivated states denied the next profile request in the already-open browser. That harness was removed after verification.
- The direct cleanup query for the status fixture found zero identity, session, profile, application, or access records. Routine fixture cleanup checked Auth identity removal.
