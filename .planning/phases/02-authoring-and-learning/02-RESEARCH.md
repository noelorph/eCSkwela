# Phase 2 Research — Authoring and learning

**Date:** 2026-11-19

## Existing foundation

- The student and professor pages under `src/app/(account)/` currently use `RoleHome`. Extend the role pages with the Phase 2 dashboard and workspace. Preserve current-role routing and the account header.
- `src/lib/access/require-current-access.ts`, `src/lib/supabase/server.ts`, and the current-access migration are the application and data patterns for checking both active role and live session. Apply equivalent checks at each exposed operation. Use a signed-in ordinary client for protected integration assertions.
- `package.json` and the runner configs have Vitest unit and integration projects, Chromium Playwright, and axe wired up. `tests/support/hosted-project.ts` guards the target and scopes fixture identities. Phase 1 remains active. Use the existing phase evidence and require the Foundation and access dependency before executing the Phase 2 tracer.

## Rule ownership and recommended implementation

| Owner | Responsibilities and enforcement |
| --- | --- |
| Courses and authoring | Own course/draft/version records, lesson ordering and references, prerequisites, revision-bound review, publication, and student catalogue projections. Validate the graph before committing affected changes. Publish atomically with the expected revision, confirmed course review, at least one currently reviewed assessment and complete policies. Freeze the published tree and select the version for new enrollments. |
| Diagnostics and assessments | Own versioned questions and keys, purpose, policy and review completeness, answer drafts, attempt limits and finalisation. Keep keys and explanations in protected storage. Use one authoritative grading operation for both purposes and one transactional result per attempt. Compare exact counts with the assessment version's threshold. Evaluate feedback disclosure even on results revisit. |
| Learning records | Own bookmark independence, version pinning, confirmations, evidence checks and one completion record per student/course. Read one shared, narrowly scoped progress model. Compute badge title/date from the completed version and completion record. |

Use version-scoped constraints and transaction guards so a stale change, conflicting submission, enrollment retry, or concurrent completion leaves one consistent result. Keep browser input to identifiers, selected answers and editable fields. Place any necessary privileged SQL in a non-exposed schema, with fixed search paths and explicit role, live-session and ownership checks. Minimise public wrappers and grants. Inspect both direct grants and RLS since they are separate controls. [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api) · [Supabase database functions](https://supabase.com/docs/guides/database/functions)

Use the source-approved `react-markdown` and `remark-gfm` for both preview and study. Neither is in the current manifest. Resolve compatible versions and pin them under authorised implementation. Disable raw HTML, constrain link targets and exclude embedded media until usable through the approved delivery boundary. Test safe rendering in both surfaces. [react-markdown security](https://github.com/remarkjs/react-markdown#security) · [remark-gfm](https://github.com/remarkjs/remark-gfm)

Review the installed Next.js guides for Server and Client Components, fetching, mutations, forms, and data security before writing code. Use server projections for initial data, Server Actions for writes, and client state for interaction. Protected content and feedback must be request-scoped and access-checked.

## Main decisions to prove

- Keep the first working journey narrow. One professor publishes a reviewed manual course with explicit fixture policy and one student enrolls, studies, submits, and receives the verified badge through regular UI. Use the same authoritative boundaries later used for expanded content and rules.
- Persist drafts before question navigation and review. The assessment owner serialises starts and finalisation under the applicable policy. An unfinished attempt remains distinct from an immutable final attempt. Diagnostic history preserves the latest completed evidence even when another attempt exists.
- Recheck completion following qualifying changes and when a prerequisite completes. For the same student, use version-specific reverse prerequisite edges for affected enrollments, verify from stored evidence, and continue only when a new completion changes eligibility. Serialize or otherwise guard concurrent verification and retain evidence. Provide a safe repeat/reconciliation path through the learning owner if follow-up verification is interrupted.
- Keep the Phase 2 diagnostic grounded in explicitly supplied reviewed content before real publication. The pre-start UI draws counts and topic names from the effective reviewed version. The planning scope uses test fixtures where permitted by milestone gates and does not choose readiness bands or course policy values.

## Validation Architecture

| Boundary | Evidence |
| --- | --- |
| Static and unit | Typegen, typecheck, lint and build. Verify validation, safe Markdown, exact threshold examples, missing policy behaviour, and state-to-UI mapping with focused tests. |
| Hosted integration | Verify migrated catalog, least-privilege grants, current-role and session restrictions, foreign record denial, stale publication, version pins, finalisation replays, attempt ceilings, keys/feedback restrictions and concurrent completion. |
| Browser | Replay professor-to-student tracer, draft recovery, catalogue/Saved, reviewed diagnostic and retake, both progress views, responsive layouts, keyboard and axe checks. |
| Human acceptance | Apply OI-009 through OI-012 only to their stated milestones. Record content and evaluation evidence separately from role-test fixtures. Use manual keyboard and screen-reader checks where automated evidence is insufficient. |

Use the exact `eCSkwela-test` target recorded in the existing guard. Before any remote migration, generate the filename with the installed CLI, inspect the exact target and proposed batch, capture a dry run, and obtain authorisation for that batch. Check the hosted catalog and regenerate database types only after the applied migration is verified.
