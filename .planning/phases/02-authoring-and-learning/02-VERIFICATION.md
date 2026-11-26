---
phase: 02-authoring-and-learning
status: human_needed
verified: 2026-11-22
source_base: a4bd352f1ccbfd0b8f5a2d3d1abc72342b797178
source_scope: Phase 02 working tree on feat/phase-02-authoring-and-learning
owner_review: approved
owner_review_scope: implementation
owner_review_date: 2026-11-22
---

# Phase 2 verification

**Goal** A professor can publish a reviewed manual text course and a student can study, receive authoritative results, and earn one verified completion badge. The observed role journeys use labelled fixtures in isolated `eCSkwela-test` (`hoshihrcjuklyyhacktd`). [Phase 2 roadmap](../../ROADMAP.md#phase-2-authoring-and-learning) · [Detailed run evidence](02-07-SUMMARY.md)

## Observed checks

- Lint, TypeScript, the warning-free Turbopack production build, 99 unit tests, and 25 serial hosted integration tests passed. At that run all 18 source and hosted test migration versions matched. Public database types were regenerated from the guarded target. [Commands, versions, and migration evidence](02-07-SUMMARY.md#verification-runs)
- The full Chromium run on the final Turbopack artifact recorded 53 passed and one opt-in live email case skipped. The professor editor and recovery, student study and professor roster, and diagnostic accessibility cases exercised axe, keyboard focus, 320 CSS-pixel reflow, and 200% CSS content zoom. [Accessibility spec](../../../tests/e2e/phase-02-accessibility.spec.ts) · [Run evidence](02-07-SUMMARY.md#verification-runs)
- Source and emitted CSS were checked independently. The tested Turbopack Tailwind loader matched the `globals.css` basename. The tested catalogue used an inline-size container with a two-column rule starting at 36rem of container width. The focused Chromium check observed one column at 320 CSS pixels and two at normal 640px, with the long title and bookmark reachable at 200% CSS content zoom. [Turbopack config](../../../next.config.ts) · [Current catalogue route](<../../../src/app/(account)/student/(redesigned)/courses/page.tsx>) · [Responsive run evidence](02-07-SUMMARY.md#verification-runs)

## Requirement trace

The roadmap criterion numbers identify the relevant Phase 2 outcomes. Each fixture result applies to the implementation exercised by the cited tests. [Requirement assignments](../../REQUIREMENTS.md#traceability) · [Official acceptance criteria](../../../docs/REQUIREMENTS.md#functional-requirements-and-acceptance-criteria)

| Requirement | Criterion | Implementation and observed evidence | Remaining milestone condition |
| --- | --- | --- | --- |
| FR-ROLE-02 | 1, 5 | Professor workspace and ownership checks allow authoring and roster reads for the owner and deny other professors. [Schema tests](../../../tests/integration/phase-02-schema.test.ts) · [Roster tests](../../../tests/integration/course-completion.test.ts) | Manual authoring and roster checks below. |
| FR-DIAG-02 | 4 | The configured reviewed diagnostic persists versioned topic outcomes. A zero-score completion, fresh-session retake resume, retained results, and separation from course credit passed with a fixture. [Diagnostic workflow](../../../tests/e2e/diagnostic-assessment.spec.ts) | [OI-010](../../../OPEN_ITEMS.md#oi-010) before real diagnostic publication or acceptance. [OI-001](../../../OPEN_ITEMS.md#oi-001) governs readiness interpretation. |
| FR-COURSE-01 | 1 | Incomplete drafts reopen with saved content. Revision checks protect deletion and preserve published versions and student evidence. [Authoring workflow](../../../tests/e2e/course-authoring.spec.ts) · [Authoring integration](../../../tests/integration/course-authoring.test.ts) | Human authoring and draft recovery check below. |
| FR-COURSE-06 | 1 | Owner publication required current course and assessment reviews and explicit policies. The workflow refused stale submissions and missing or invalidated reviews. Revised content left existing enrollments and results pinned. [Role tracer](../../../tests/e2e/phase-02-tracer.spec.ts) · [Authoring integration](../../../tests/integration/course-authoring.test.ts) | [OI-009](../../../OPEN_ITEMS.md#oi-009), [OI-011](../../../OPEN_ITEMS.md#oi-011) and [OI-012](../../../OPEN_ITEMS.md#oi-012) before real publication and relevant content acceptance. |
| FR-ASSESS-01 | 2, 4 | The manual editor persisted both question formats, keys and mappings. Database grading produced versioned scores and mapped topic results from stored answers. [Authoring integration](../../../tests/integration/course-authoring.test.ts) · [Attempt integration](../../../tests/integration/assessment-attempts.test.ts) | [OI-010](../../../OPEN_ITEMS.md#oi-010) and [OI-012](../../../OPEN_ITEMS.md#oi-012) precede acceptance of the applicable real assessment material. |
| FR-ASSESS-03 | 2 | The shared draft action refuses generated inputs and gives video requests a manual-authoring explanation. The Phase 2 editor provides text-course authoring. Phase 3 verified manual assessment authoring on a video course fixture. [Draft action](../../../src/features/assessments/mutations/assessment-draft.server.ts) · [Video summary](../03-files-and-processing/03-05-SUMMARY.md) | Refusal through the actual AI interface and endpoint awaits Phase 4. |
| FR-ASSESS-04 | 2 | Publication guards enforce explicit completion and assessment policies. Hosted checks verified exact passing thresholds, attempt limits, released feedback and repeat-safe finalisation. [Attempt integration](../../../tests/integration/assessment-attempts.test.ts) · [Authoring integration](../../../tests/integration/course-authoring.test.ts) | [OI-011](../../../OPEN_ITEMS.md#oi-011) before relevant real publication, grading and completion acceptance. |
| FR-LEARN-01 | 3 | Approved students enrolled immediately and studied their pinned version before diagnostic completion. An assessment passed while a prerequisite remained outstanding. [Student workflow](../../../tests/e2e/student-learning.spec.ts) · [Progress workflow](../../../tests/e2e/course-progress.spec.ts) | Apply the real published-course gates at the relevant milestone. |
| FR-LEARN-02 | 3 | Saving a course did not enroll the student. Removing a bookmark preserved enrollment and remained possible after the bookmarked item became unavailable. [Student integration](../../../tests/integration/student-learning.test.ts) | Human catalogue and bookmark check below. |
| FR-LEARN-04 | 5 | An owner-scoped roster reports the pinned version, progress status and course-specific counts. Unrelated professors, students and revoked sessions received no roster. [Completion integration](../../../tests/integration/course-completion.test.ts) | Human comparison of checklist, badge and owner roster below. |
| FR-LEARN-05 | 5 | Completion waited for the pinned required lessons, qualifying assessments and prerequisite completions. Earlier passes remained eligible after later failures. Concurrent and repeated checks retained one completion and one derived badge. [Completion integration](../../../tests/integration/course-completion.test.ts) · [Progress workflow](../../../tests/e2e/course-progress.spec.ts) | Apply [OI-009](../../../OPEN_ITEMS.md#oi-009), [OI-011](../../../OPEN_ITEMS.md#oi-011) and [OI-012](../../../OPEN_ITEMS.md#oi-012) for real-course acceptance. |

Independent faculty review remains unverified under [OI-007](../../../OPEN_ITEMS.md#oi-007) and [OI-030](../../../OPEN_ITEMS.md#oi-030). The Phase 2 slices establish version retention, diagnostic retakes, student progress and a single derived badge. Recommendation gating and evidence selection, saved-path progress and retention, and integrated moderation remain unverified for FR-DIAG-01, FR-DIAG-03, FR-COURSE-07, FR-LEARN-03 and FR-LEARN-06. [Cross-phase obligations](../../ROADMAP.md#cross-phase-obligations-and-gates)

## Human Verification

All four checks are pending. Record the fixture, browser, assistive technology, viewport, zoom, focus transitions, and announcements in the agreed reference environment. [Human UAT worksheet](02-HUMAN-UAT.md) · [OI-005](../../../OPEN_ITEMS.md#oi-005) · [OI-029](../../../OPEN_ITEMS.md#oi-029)

1. **Professor authoring and draft recovery.** Walk the tabs and Markdown editor by keyboard and screen reader. Check validation, the stale-save recovery action, and focus in and after closing the named deletion dialog.
2. **Student study, assessment and progress.** Bookmark and enroll with an outstanding prerequisite. Verify lesson navigation, native answer controls, review, results and completion announcements. Compare the checklist, dated badge and owning professor’s roster.
3. **Diagnostic and retake history.** Check unavailable and reviewed-fixture states. Complete an attempt and begin a retake. Verify that the focused headings and announcements distinguish the latest completed result, previous results and unfinished work.
4. **Native zoom and reflow.** Repeat representative editor, student and roster tasks at 320 CSS pixels and at 200% native browser zoom. Look for clipping of long titles and instructional code, controls that cannot be reached, and lost or obscured focus.

## Disposition

The project owner approved the Phase 2 implementation and its commit on November 22, 2026. Phase closeout awaits the human verification checkpoint. On November 25, `16c4432` addressed the duplicate draft finding with owner-scoped retries. The repair handoff records the lost-response and concurrent retry checks. [Final review notes](02-07-SUMMARY.md#review-disposition) · [Repair evidence](../03-files-and-processing/.continue-here.md#evidence-by-fix)
