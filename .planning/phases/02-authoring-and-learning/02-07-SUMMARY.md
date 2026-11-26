---
phase: 02-authoring-and-learning
plan: "07"
status: human_needed
---

# Plan 02-07 summary

Phase 2 implements manual text-course authoring, versioned assessment and diagnostic attempts, independent bookmarks and enrollment, and shared progress with one verified badge per student and course. The automated journeys use labelled fixtures in the isolated eCSkwela-test project (`hoshihrcjuklyyhacktd`).

## Verification runs

Runs used the working tree on `feat/phase-02-authoring-and-learning` at base `a4bd352f1ccbfd0b8f5a2d3d1abc72342b797178`. Toolchain versions were Node 24.22.1, npm 11.19.1, Next 16.4.6, Vitest 4.1.12, Playwright 1.65.0, Chromium 158.0.8127.18, axe Playwright 4.14.0, Supabase CLI 3.2.0, and hosted Postgres 17.12. The database guard verified the exact test target, all 18 local and hosted migration versions matched, and the public database types were regenerated. Hosted runs used disposable owner, student, reviewer and operator accounts and course and diagnostic fixtures scoped by each run.

| Command | Result |
| --- | --- |
| `npm run lint` and `npm run typecheck` | Passed. |
| `npm run build` | Standard Turbopack production build passed without warnings. The emitted CSS includes the inactive-panel utility, the catalogue container breakpoint and course workspace styles. |
| `npm run test:unit` | 99 passed in 14 files. The latest run took 1.74 seconds. |
| `npm run test:integration -- --maxWorkers=1` | 25 passed in 17 files in 354.87 seconds. The default parallel run hit hosted Auth request limits. The serial rerun used the existing provider settings. |
| `npm run test:e2e -- --project=chromium` with the Webpack fallback | Initial full run had 49 passed, four failed and one opt-in email check skipped in 13.7 minutes. The existing fallback omitted Tailwind utilities. The other failures prompted restoring the student loading text, scoping the approval live-region assertion, and opening the roster check in an explicit browser context for axe. |
| `npm run test:e2e -- tests/e2e/phase-02-accessibility.spec.ts --project=chromium` with the first Turbopack build | Professor and diagnostic cases passed. The student case exposed long-title clipping at 200% CSS content zoom. The catalogue now selects the column count using its available container width. A focused local Chromium check passed for the long title and bookmark at 200%, with one column at 320 CSS pixels and two at normal 640 px. |
| `npm run test:e2e -- --project=chromium` on the final Turbopack artifact | 53 passed and one opt-in live email case skipped in 14.6 minutes. All three Phase 2 accessibility cases and both affected account regressions passed. The runner used one worker and loopback port 3183. The temporary operator was removed and the run-owned fixtures were cleaned up. |
| `git diff --check` | Passed. |

## Roadmap evidence

| Criterion | Automated evidence | Remaining acceptance work |
| --- | --- | --- |
| 1. Review, publication and version retention | [Course authoring browser checks](../../../tests/e2e/course-authoring.spec.ts), [authoring integration](../../../tests/integration/course-authoring.test.ts) and the [role tracer](../../../tests/e2e/phase-02-tracer.spec.ts) exercise draft recovery, unpublished deletion, stale conflicts, policy and review refusal, owner publication, and retention of pinned enrollments and previous results. | Real course material and policies depend on [OI-009](../../../OPEN_ITEMS.md#oi-009), [OI-011](../../../OPEN_ITEMS.md#oi-011) and [OI-012](../../../OPEN_ITEMS.md#oi-012). Path availability and moderation integration belong to Phase 4. |
| 2. Reviewable questions and authoritative grading | Authoring checks exercise multiple choice and true/false in the same assessment, including the published completion and assessment policies. [Attempt integration](../../../tests/integration/assessment-attempts.test.ts) verifies pass boundaries, attempt limits, withheld or released feedback, repeated submission, and retention of earlier passes. | Phase 3 covers authored video assessments. Phase 4 covers refusal at the actual AI video-assessment generation entry points. Phase 2 creates text drafts and accepts manually entered questions. Real assessment and policy review depends on OI-011 and OI-012. |
| 3. Bookmarks and immediate study | [Student learning browser checks](../../../tests/e2e/student-learning.spec.ts) and [integration](../../../tests/integration/student-learning.test.ts) exercise independent bookmarks and enrollment, direct study with outstanding diagnostic or prerequisite conditions, version pinning, fresh-session resume, and paused history. [Course progress](../../../tests/e2e/course-progress.spec.ts) includes taking and passing an assessment while a prerequisite remains outstanding. | Relevant published-course acceptance depends on OI-009, OI-011 and OI-012. Recommendation eligibility belongs to Phase 4. |
| 4. Shared diagnostic and durable retakes | [Diagnostic browser checks](../../../tests/e2e/diagnostic-assessment.spec.ts) exercise answered and unanswered review, private results, a zero-score topic, preservation of previous and latest completed results, exact retake resume in a fresh session, and no course completion from the diagnostic. | Real diagnostic review and acceptance depend on [OI-010](../../../OPEN_ITEMS.md#oi-010). Readiness interpretation depends on [OI-001](../../../OPEN_ITEMS.md#oi-001). Recommendation gating, latest completed evidence selection and preservation of earlier accepted paths belong to Phase 4. |
| 5. Shared progress and single badge | Course progress and the tracer exercise the shared student and owner professor views from a blocked prerequisite to completion. [Completion integration](../../../tests/integration/course-completion.test.ts) verifies pinned requirements, earlier passes after later failures, concurrent completion, idempotent retries, one retained badge, and scoped roster disclosure. | Real course and grading acceptance depends on OI-009, OI-011 and OI-012. Shared saved-path progress and retention through path deletion belong to Phase 4. |

## Human verification checkpoint

Record the route, fixture, browser, assistive technology, viewport, zoom, focus transitions and announcements for each check. The accessibility acceptance environment is tracked in [OI-005](../../../OPEN_ITEMS.md#oi-005) and [OI-029](../../../OPEN_ITEMS.md#oi-029).

- In `/professor`, open the named draft actions by keyboard, verify initial and contained dialog focus, dismiss with Escape and check that focus returns to the invoking control. In the editor, navigate tab, Markdown and lesson controls, trigger a validation failure, and use the reload recovery in a stale draft.
- In the student catalogue, bookmark and enroll in an available fixture with an unmet prerequisite. Navigate lesson controls, use native radio keys to select answers, and check the review, submission, result and badge announcements. Compare the student checklist and the owning professor’s roster.
- Check unavailable and reviewed-fixture diagnostic states, including current attempt position, latest result and previous results after a retake. Confirm that headings, result labels and focus distinguish these states.
- Repeat representative routes at 320 CSS pixels and native browser zoom of 200% with long titles and instructional code. Record clipping, focus visibility, and what the screen reader announces. The automated accessibility spec uses axe, keyboard input, 320 CSS pixels and CSS content zoom.
- Record the actual reviewed lesson inventory and mappings, diagnostic version and keys, per-course policies, and assessment review evidence before making any real-content acceptance claim.

## Review disposition

Independent code, UI, security and final reviews were completed. The final review prompted visible failure references with matching redacted logs, accurate paused-course status, and professor copy tied to the course's current availability. At that checkpoint a repeated first-draft creation after a lost response could create a second blank draft. The recovery message directed the professor to reload and check the workspace.

The project owner approved the Phase 2 implementation and its commit on November 22, 2026. Plan 02-07 still awaits the manual checks above. At verification the branch base included eight Phase 1 commits beyond the recorded `origin/main`. [Approval record](02-VERIFICATION.md#disposition)

On November 25, `16c4432` fixed the first-draft replay finding. Its regression checks recovered the original draft after a lost response and under concurrent requests. The same repair handoff records the later database-owned diagnostic availability fix in `5ba5a03`. [Repair evidence](../03-files-and-processing/.continue-here.md#evidence-by-fix)
