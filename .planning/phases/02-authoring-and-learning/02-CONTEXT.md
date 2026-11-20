# Phase 2: Authoring and learning - Context

**Gathered:** 2026-11-19
**Status:** Ready for planning

<domain>

## Phase Boundary

An approved professor can author and publish a reviewed manual text course and publish revisions. An approved student can browse, bookmark, enroll, study, take versioned assessments, and earn a badge from verified completion. The shared professor-reviewed diagnostic has its own results and retake history. Students and the owning professor see relevant progress from the same records.

Phase 3 owns private video lessons and document processing. Phase 4 owns AI authoring, recommendations, and saved-path integration. Apply the manual-only assessment rule for video courses at the applicable boundary. Use labelled fixtures under the roadmap's content gates. Publication of real content requires the applicable reviewed materials and professor-supplied policies.

</domain>

<decisions>

## Implementation Decisions

### Course editor and publication

- **D-01:** Tabbed editor with Lessons, Assessments, and Review. Professors can switch tabs and save incomplete drafts.
- **D-02:** Ask before switching. Offer Save and switch, Discard and switch, or Stay here.
- **D-03:** Publication checklist with a link to resolve each missing policy or review. Enable Publish once all checks pass.
- **D-04:** Edit as new draft opens a copy of the published version in the same editor and shows the live and editable versions. Existing enrollments and results keep their original versions.

### Student dashboard and catalogue

- **D-05:** Lead with Continue learning and enrolled courses. Use Browse courses as the primary action before the first enrollment. Keep the diagnostic as a separate visible entry.
- **D-06:** Give the catalogue a dedicated Saved view for bookmarks, linked from the dashboard.
- **D-07:** Put Enroll on the course details page. Show outstanding prerequisites there as completion conditions and allow immediate enrollment.
- **D-08:** Show the title, short description, bookmark control, and Enrolled status where applicable. Present prerequisites on the course details page.

### Lesson and assessment experience

- **D-09:** Show one lesson at a time, with Previous and Next links and an outline for jumping between lessons. Students explicitly mark required lessons as complete.
- **D-10:** Show one question at a time and indicate the question count. Students can go back and revise answers, and can identify unanswered questions before a single final submission.
- **D-11:** Give each submitted attempt a revisitable results page. Show the score, course assessment pass status and remaining attempts, and diagnostic topic outcomes where applicable. Release answers and explanations according to the published feedback policy.
- **D-12:** Lead with the latest completed result and link to earlier attempts. Offer Retake or Resume retake as applicable, and keep the latest completed result visible during an unfinished retake.
- **D-13:** Save the current answer as the student moves between questions so they can resume where they left off. Grade only after final submission.
- **D-14:** Show a review screen with each question's answered or unanswered status, links to revisit questions, and a Submit answers action.
- **D-15:** Show an assessment overview with the question count, passing threshold, remaining attempts, and feedback timing above Start assessment.
- **D-16:** Lead with Try again after a nonpassing result with attempts left. Lead with Back to course after a pass or when no attempts remain. Any further attempt must follow the published policy.

### Progress and completion

- **D-17:** Lead with a completion checklist on the course progress page. Group required lessons, assessments, and prerequisites, show their status, and link to available next actions.
- **D-18:** Check completion automatically when a student records qualifying progress or completes an outstanding prerequisite. Show the badge when the backend verifies all conditions.
- **D-19:** Show badges on the student dashboard and the completed course's progress page with the course title and completion date.
- **D-20:** Lead with enrolled, in-progress, and completed counts, followed by a roster showing each student's progress in that course.

### First-time diagnostic

- **D-21:** Open a dedicated Diagnostic overview that explains computer science foundations and how the diagnostic helps tailor learning paths. Show the question count and Start diagnostic, and explain that students can browse and study at any time.
- **D-22:** Explain that the diagnostic is currently unavailable and offer Back to dashboard.
- **D-23:** List the topic names covered by the published diagnostic.
- **D-24:** Use Back to dashboard as the primary action. The results page remains accessible from Diagnostic.

### Professor course workspace

- **D-25:** Use one row per course with Draft, Published, or Published · Revision in progress status. A course with a live version and an editable revision stays in one row.
- **D-26:** Show Continue draft, Resume revision, or View course, depending on the status. View course opens the published course overview, which offers Edit as new draft.
- **D-27:** Open the Phase 2 text editor immediately. Professors can enter a title, write lessons, and save an incomplete draft.
- **D-28:** Place Delete draft in the course row's actions menu. Identify the draft in the confirmation. When deleting a draft revision, explain that the published course remains available.

### Lesson editing

- **D-29:** Show Markdown and the rendered preview side by side on wide screens. Use Write and Preview tabs on smaller screens.
- **D-30:** Provide Move up and Move down buttons in the lesson outline for keyboard, mouse, and touch use.
- **D-31:** List all lessons together on the Review tab and let professors explicitly set each lesson to Required or Optional there.
- **D-32:** Show and link to the affected questions. The professor updates their references before deleting the lesson.

### Assessment editing

- **D-33:** Use an ordered question list and a focused editor for one question at a time. Show the prompt, options, answer key, explanation, and topic mappings in that editor.
- **D-34:** Show missing-field status in the question list. Opening a flagged question identifies the specific fields that still need work.
- **D-35:** Put each assessment’s passing percentage, attempt rule, feedback timing, and Required or Optional status in its editor. The Review tab links to missing settings.
- **D-36:** Confirm review in the assessment editor, where the professor can inspect the questions, answer keys, and policies. Show the confirmation status in the course publication checklist.

</decisions>

<canonical_refs>

## Canonical References

Read these before planning or implementing.

### Scope and milestone gates

- `.planning/ROADMAP.md` Phase 2 defines scope, dependencies, acceptance outcomes, and cross-phase obligations.
- `.planning/REQUIREMENTS.md` maps requirements to milestone phases.
- `docs/REQUIREMENTS.md` defines professor ownership, diagnostics, authoring, assessment, learning, and accessibility acceptance criteria.
- `OPEN_ITEMS.md` owns outstanding status and milestone conditions, including OI-001, OI-009 through OI-012, and OI-017.

### Rule ownership and records

- `ARCHITECTURE.md` defines module responsibilities and shared trust boundaries.
- `docs/SYSTEM_DESIGN.md` defines authorised operations, review invalidation, publication, assessment policies, grading, and verified completion.
- `docs/DATA_MODEL.md` defines immutable versions, scoped progress, exact results, record retention, and derived badges.
- `docs/adr/ADR-005-immutable-published-course-versions.md` records the version-pinning decision.
- `docs/adr/ADR-006-completion-derived-badges.md` records the single-completion badge decision.
- `docs/adr/ADR-008-check-current-access-per-operation.md` requires current access checks at protected operations.

### Phase 1 and development standards

- `.planning/phases/01-foundation-and-access/01-CONTEXT.md` and `.planning/phases/01-foundation-and-access/01-UI-SPEC.md` capture inherited role access, account UI, and accessibility decisions.
- `AGENTS.md` defines documentation governance and the required review of installed Next.js guides.
- `docs/TECH_STACK.md` records the approved toolchain and isolated environment.
- `docs/adr/ADR-010-hosted-isolated-test-project.md` defines the hosted test boundary.
- `docs/standards/TYPESCRIPT.md`, `docs/standards/CODING_STANDARDS.md`, `docs/standards/TESTING.md`, and `docs/standards/GIT_WORKFLOW.md` govern implementation and verification.

</canonical_refs>

<code_context>

## Existing Code Insights

- The approved role entry points are `src/app/(account)/professor/page.tsx` and `src/app/(account)/student/page.tsx`. They currently render the shared role landing in `src/lib/access/role-home.tsx`.
- Reuse current access from `src/lib/access/require-current-access.ts` and the existing account header in `src/components/layout/account-header.tsx`. Phase 2 adds the professor workspace and student dashboard at the role entry points and checks access on every protected operation.
- Follow the existing server action and input-validation conventions in `src/app/actions/profile.ts` and `src/lib/validation/profile.ts`. Use the typed server data access patterns in `src/lib/supabase/server.ts` and `src/lib/supabase/database.types.ts`.
- Extend hosted integration and browser checks using `tests/support/hosted-project.ts` and `tests/support/accessibility.ts` where relevant. Read the current Phase 1 state and its evidence before relying on a foundation workflow.

</code_context>

<specifics>

## Specific Ideas

- The planned interaction labels are preserved in the decisions above. Existing Phase 1 account UI provides the starting point for Phase 2 design.

</specifics>

<deferred>

## Deferred Ideas

- The roadmap assigns private video lessons to Phase 3. Showing a format choice once both formats are available was discussed as a future option. Phase 2 opens the manual text editor directly.

</deferred>

---

*Phase: 02-Authoring and learning*
*Context gathered: 2026-11-19*
