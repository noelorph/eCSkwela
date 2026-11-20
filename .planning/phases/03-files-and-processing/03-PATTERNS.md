# Phase 3 implementation patterns

| Extension | Existing pattern or planned handoff | Reuse |
| --- | --- | --- |
| File and status Route Handlers | `src/lib/access/require-current-access.ts`, `src/lib/supabase/server.ts` | Use the current user context on every request. Resolve permissions and approved references before calling the server-only Storage or processing adapter. Keep Next.js cookie access outside the standalone worker. |
| Transactional rules | `supabase/migrations/20261119035555_current_access.sql`, `supabase/migrations/20261119044524_admin_application_review.sql` | Use current access predicates, private functions where needed, fixed search paths, explicit privileges, and a narrow caller-visible projection. Extend Phase 2's version and ownership guards. |
| Import actions and draft review | `src/app/actions/profile.ts`, `src/app/(account)/settings/profile/profile-form.tsx`, [02-03](../02-authoring-and-learning/02-03-PLAN.md) | Validate `unknown` inputs, return bounded action feedback, recheck permissions on save, and use the existing editor and Review tab. |
| Pinned study and safe rendering | [02-02](../02-authoring-and-learning/02-02-PLAN.md), [02-04](../02-authoring-and-learning/02-04-PLAN.md) | Use the Phase 2 lesson view, enrollment resolver, Markdown renderer, and lesson acknowledgment. Add the video variant and reuse the manual assessment flow. |
| Fixtures and verification | `tests/support/hosted-project.ts`, `tests/support/accessibility.ts`, `tests/e2e/profile-access.spec.ts` | Guard the exact hosted target, exercise signed-in ordinary clients, create labelled fixtures, and scope cleanup. Use role and label locators and waiting assertions. |

The Phase 2 links describe planned integration points. Reconcile their physical paths and contracts against the completed implementation when Phase 3 starts.
