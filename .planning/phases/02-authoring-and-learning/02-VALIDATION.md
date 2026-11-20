---
phase: "02"
slug: authoring-and-learning
status: planned
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-19"
---

# Phase 2 Validation Strategy

## Infrastructure and sampling

Use the existing Vitest unit/integration projects, Chromium Playwright and axe configuration. Use the target guard for all hosted tests, then create and clean only labelled fixtures owned by that run. Each plan creates its named missing test files as part of its work. Record setup prerequisites and observed durations. No runner bootstrap is scheduled.

Run the focused test after the corresponding task, run the tracer before expansion, and rerun the earlier affected paths at each dependency boundary. Before verification, run the full command in 02-07-01. Report the commit, target, exact versions, fixture scope, test cases, and results with correct classifications. All commands in the table are planned.

## Verification map

| Task | Wave | Requirement | Threat | Evidence | Automated command | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 02-01-01 | 1 | FR-ROLE-02, FR-DIAG-02, FR-COURSE-06, FR-ASSESS-01, FR-ASSESS-04, FR-LEARN-05 | T-02-01, T-02-02 | Prepare additive records, policies, and transaction boundaries | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Pending |
| 02-01-02 | 1 | FR-COURSE-06 | T-02-01, T-02-02 | Approve the exact hosted test migration batch | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Pending |
| 02-01-03 | 1 | FR-ROLE-02, FR-ASSESS-01, FR-LEARN-05 | T-02-01, T-02-02 | Apply approved migrations and check the live schema | `npm run test:integration -- tests/integration/phase-02-schema.test.ts && npm run typecheck` | Pending |
| 02-02-01 | 2 | FR-ROLE-02, FR-COURSE-01, FR-COURSE-06, FR-ASSESS-01, FR-ASSESS-04, FR-LEARN-01, FR-LEARN-05 | T-02-03, T-02-04 | Publish and finish one manual text course through the real application | `npm run test:e2e -- tests/e2e/phase-02-tracer.spec.ts --project=chromium && npm run lint && npm run typecheck` | Pending |
| 02-03-01 | 3 | FR-ROLE-02, FR-COURSE-01, FR-COURSE-06 | T-02-05, T-02-06 | Save, reopen, review, and publish a revised course | `npm run test:e2e -- tests/e2e/course-authoring.spec.ts --project=chromium` | Pending |
| 02-03-02 | 3 | FR-COURSE-06, FR-ASSESS-01, FR-ASSESS-03, FR-ASSESS-04 | T-02-05, T-02-06 | Expand lesson and assessment editing and enforce publication checks | `npm run test:integration -- tests/integration/course-authoring.test.ts && npm run test:e2e -- tests/e2e/course-authoring.spec.ts --project=chromium` | Pending |
| 02-04-01 | 4 | FR-LEARN-01, FR-LEARN-02 | T-02-07, T-02-08 | Browse, bookmark, enroll, and reopen the pinned lesson | `npm run test:e2e -- tests/e2e/student-learning.spec.ts --project=chromium` | Pending |
| 02-04-02 | 4 | FR-LEARN-01, FR-LEARN-02 | T-02-07, T-02-08 | Protect student and pinned-version operations | `npm run test:integration -- tests/integration/student-learning.test.ts` | Pending |
| 02-05-01 | 5 | FR-DIAG-02, FR-ASSESS-01 | T-02-09, T-02-10 | Complete the shared diagnostic, resume a retake, and reopen results | `npm run test:e2e -- tests/e2e/diagnostic-assessment.spec.ts --project=chromium` | Pending |
| 02-05-02 | 5 | FR-ASSESS-01, FR-ASSESS-04, FR-DIAG-02 | T-02-09, T-02-10 | Verify exact grading, course policies and controlled feedback | `npm run test:integration -- tests/integration/assessment-attempts.test.ts && npm run test:e2e -- tests/e2e/diagnostic-assessment.spec.ts --project=chromium` | Pending |
| 02-06-01 | 6 | FR-ROLE-02, FR-LEARN-04, FR-LEARN-05 | T-02-11, T-02-12 | Complete an outstanding prerequisite and see consistent progress and badge | `npm run test:e2e -- tests/e2e/course-progress.spec.ts --project=chromium` | Pending |
| 02-06-02 | 6 | FR-LEARN-04, FR-LEARN-05 | T-02-11, T-02-12 | Prove repeat safety and progress disclosure across versions | `npm run test:integration -- tests/integration/course-completion.test.ts` | Pending |
| 02-07-01 | 7 | All phase requirements | T-02-13 | Replay the full approved-role journey against the verified schema | `npm run lint && npm run typecheck && npm run build && npm run test:unit && npm run test:integration && npm run test:e2e -- --project=chromium` | Pending |
| 02-07-02 | 7 | NFR-UX-01, NFR-UX-02 | T-02-13 | Verify accessibility and responsive states | `npm run test:e2e -- tests/e2e/phase-02-accessibility.spec.ts --project=chromium` | Pending |
| 02-07-03 | 7 | FR-DIAG-02, FR-COURSE-06, FR-ASSESS-04, NFR-UX-01 | T-02-13 | Review content conditions and manual accessibility evidence | `npm run test:e2e -- tests/e2e/phase-02-accessibility.spec.ts --project=chromium` | Pending |

## Manual evidence

| Evidence | Required action |
| --- | --- |
| Exact hosted migration authorisation | Review the additive migration SQL, existing ledger, target proof, dry run and compensation plan. Approve the exact batch before any hosted schema application. |
| Keyboard and screen-reader journey | Walk authoring, unsaved/edit errors, catalogue and enrollment, assessment review/submission, results, and checklist. Record focus and announcements separately from axe. |
| Content-backed acceptance | Apply OI-009 through OI-012 to their exact milestones. Label fixture-based role tests and report outstanding real-content conditions. |
| Later integrations | Video publishing and AI generation entry points, recommendation/path integration and academic evaluation require phase-specific evidence. |

The map covers all 15 planned tasks. Implementation and evidence execution are pending.
