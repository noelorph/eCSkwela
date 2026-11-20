# Phase 2 implementation patterns

| Proposed area | Closest existing pattern | Reuse |
| --- | --- | --- |
| Role homes and protected pages | `src/lib/access/role-home.tsx`, `src/components/layout/account-header.tsx` | Request-time current access and role redirection, shared header, semantic landmarks. |
| Validated server mutations | `src/app/actions/profile.ts`, `src/lib/validation/profile.ts`, `src/lib/accounts/profile.ts` | Validate untrusted input, invoke a shared server rule owner, return a bounded result. |
| Private transactional reads and writes | `supabase/migrations/20261119035555_current_access.sql`, `supabase/migrations/20261119044524_admin_application_review.sql` | Explicit grants, private checks and bounded wrappers. Re-evaluate affected permissions and record types for learning and authoring. |
| Guided interactions and confirmation | `src/app/(account)/settings/profile/profile-form.tsx`, `src/app/(admin)/admin/applications/[applicationId]/decision-dialog.tsx` | Reuse status feedback, explicit actions, fields and dialog focus patterns. |
| Test readiness, isolated identity and accessibility | `tests/support/hosted-project.ts`, `tests/support/accessibility.ts`, `tests/e2e/profile-access.spec.ts` | Guard target, create run-owned identities, assert through ordinary access and remove the run's authorized fixtures. |
