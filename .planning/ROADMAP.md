# Roadmap: eCSkwela

## Overview

Deliver the approved supplementary-learning prototype through five milestones covering secure access, manual reviewed courses and learning, private files and processing, controlled AI and accepted learning paths, and integrated evaluation and demonstration. Each of the 56 formal requirements has one completion-owning phase. [REQUIREMENTS.md](REQUIREMENTS.md) and its owning sources define full acceptance.

The plans use standard granularity and sequential phase IDs. The [root roadmap](../ROADMAP.md) records the original milestone windows, including the November 27, 2026 demonstration target. The [open-items register](../OPEN_ITEMS.md) records delivery and acceptance evidence.

## Phases

Integer phases are the planned work; decimal phases are reserved for later authorised insertions.

- [x] **Phase 1: Foundation and access** - Applicants and approved users can securely access their permitted account and profile workflows. Completed 2026-11-21.
- [ ] **Phase 2: Authoring and learning** - A professor can publish a reviewed manual text course and a student can study, receive authoritative results, and earn one verified completion badge.
- [ ] **Phase 3: Files and processing** - Professors can offer private video lessons and turn supported documents into reviewable source content without losing saved work.
- [ ] **Phase 4: AI and learning paths** - Students can receive, understand, accept, follow, and revise grounded paths while professors use reviewed AI drafts under enforced spending controls.
- [ ] **Phase 5: Evaluation and demonstration** - Evaluators can reproduce the integrated prototype and assess its technical, demonstration, and educational outcomes from recorded evidence.

## Phase Details

### Phase 1: Foundation and access

**Goal**: Applicants and approved users can securely access their permitted account and profile workflows.
**Depends on**: Nothing (first phase)
**Requirements**: FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-04, FR-AUTH-05, FR-AUTH-06, FR-ROLE-04
**Success Criteria** (what must be TRUE):

1. An applicant can register for a student or professor role, see a pending or decided application, and receive approved access only after the required identity checks and administrator decision; public registration cannot create an administrator.
2. A trusted administrator can complete TOTP MFA and approve or reject applications; a password-only administrator session and unauthorised role changes are refused.
3. Each approved role can sign in, while invalid credentials and pending, rejected, suspended, or deactivated access cannot enter approved-role functions; current restrictions apply to the next protected operation.
4. Each role can recover and change its password through a valid authorisation; expired or invalid recovery cannot change it, and the replaced password no longer permits sign-in.
5. A user can save permitted profile changes without changing authorisation, then sign out of the current device; subsequent protected operations using that revoked session fail.

Plans: 15/15 complete across 10 waves (37 tasks). The owner approved the phase, and the redesigned branch passed the isolated hosted and browser checks. [Phase verification](phases/01-foundation-and-access/01-VERIFICATION.md)
**Wave 1**
- [x] 01-01-PLAN.md — [Establish the verified test/tool boundary that every Phase 1 change depends on](phases/01-foundation-and-access/01-01-PLAN.md)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-02-PLAN.md — [Author the additive security and identity migration plus live integration specifications before any hosted push](phases/01-foundation-and-access/01-02-PLAN.md)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-03-PLAN.md — [Obtain human go/no-go and apply the reviewed schema to the isolated hosted test project](phases/01-foundation-and-access/01-03-PLAN.md)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 01-04-PLAN.md — [Ship and verify the first real Phase 1 vertical tracer before any feature expansion](phases/01-foundation-and-access/01-04-PLAN.md)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 01-05-PLAN.md — [Expand the proven access skeleton into public registration and email-confirmation workflows](phases/01-foundation-and-access/01-05-PLAN.md)
- [x] 01-13-PLAN.md — [Implement the minimum trusted administrator assignment boundary required by FR-AUTH-03 before any production admin journey](phases/01-foundation-and-access/01-13-PLAN.md)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 01-06-PLAN.md — [Add role-aware sign-in, restricted routing, and approved role homes on the verified access context and trusted administrator assignment](phases/01-foundation-and-access/01-06-PLAN.md)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 01-08-PLAN.md — [Implement password reset request, recovery-session validation, password replacement, and dedicated invalid-link handling](phases/01-foundation-and-access/01-08-PLAN.md)
- [x] 01-14-PLAN.md — [Complete the applicant application-status workflow independently of public registration and later administrator UI](phases/01-foundation-and-access/01-14-PLAN.md)
- [x] 01-15-PLAN.md — [Add the bounded administrator TOTP enrollment/challenge workflow after trusted assignment and authoritative sign-in routing are established](phases/01-foundation-and-access/01-15-PLAN.md)

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 01-07-PLAN.md — [Deliver the aal2 admin application-review workflow with atomic immutable decisions and honest concurrency handling](phases/01-foundation-and-access/01-07-PLAN.md)
- [x] 01-10-PLAN.md — [Complete authenticated account settings, password change, account menu, remote-first sign-out, and expired-session handling](phases/01-foundation-and-access/01-10-PLAN.md)

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 01-12-PLAN.md — [Converge all Phase 1 surfaces on the approved visual/accessibility contract and prove the complete cross-role journey](phases/01-foundation-and-access/01-12-PLAN.md)

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 01-09-PLAN.md — [Gate and prove the selected no-cost custom SMTP delivery path](phases/01-foundation-and-access/01-09-PLAN.md)
- [x] 01-11-PLAN.md — [Resolve the admin lost-authenticator gap through a bounded supported-API proof and explicit owner recovery decision](phases/01-foundation-and-access/01-11-PLAN.md) (NO-GO for factor reset)

**UI hint**: yes

**Milestone gates**: [OI-003](../OPEN_ITEMS.md#oi-003) and [OI-004](../OPEN_ITEMS.md#oi-004) must be settled before affected authentication/recovery completion. Apply [OI-013](../OPEN_ITEMS.md#oi-013), [OI-014](../OPEN_ITEMS.md#oi-014), and [OI-015](../OPEN_ITEMS.md#oi-015) to the integrations and persistent access workflows they enable. [OI-022](../OPEN_ITEMS.md#oi-022) and [OI-023](../OPEN_ITEMS.md#oi-023) precede hosted end-to-end tests or potentially billable service use; partial independent implementation can proceed.

### Phase 2: Authoring and learning

**Goal**: A professor can publish a reviewed manual text course and a student can study, receive authoritative results, and earn one verified completion badge.
**Depends on**: Phase 1
**Requirements**: FR-ROLE-02, FR-DIAG-02, FR-COURSE-01, FR-COURSE-06, FR-ASSESS-01, FR-ASSESS-03, FR-ASSESS-04, FR-LEARN-01, FR-LEARN-02, FR-LEARN-04, FR-LEARN-05
**Success Criteria** (what must be TRUE):

1. A professor can save and reopen incomplete manual drafts, delete unpublished drafts, review and publish their own course without administrator publication approval, and publish revisions without changing existing enrollment or result versions; missing or invalidated review and policies block publication.
2. Professors can review manually authored multiple-choice and true/false questions and define required lessons/assessments, passing percentages, attempt rules, and feedback timing. Submitted answers receive backend-calculated versioned results, and video-course AI assessment requests are refused.
3. An approved student can bookmark independently of enrollment and immediately enroll, study, and take permitted assessments before diagnostic completion or prerequisite fulfillment; outstanding prerequisites are explained as completion conditions.
4. A student can complete the shared professor-reviewed diagnostic and retake it while preserving prior attempts. Any completed score satisfies the diagnostic prerequisite for later recommendations, an unfinished retake does not replace the latest completed evidence, and diagnostic completion does not complete a course.
5. Student dashboard and course progress and authorised professor course views use the same learning records. Completion requires all pinned-version lesson, assessment, and prerequisite evidence; earlier results remain stored and repeated or simultaneous completion produces one retained badge per student/course.

**Plans**: 6/7 complete across 7 waves (15 tasks). The owner approved the implementation. Plan 02-07 passed automated verification and awaits its human checkpoint. [Approval record](phases/02-authoring-and-learning/02-VERIFICATION.md#disposition)

**Wave 1** *(requires Phase 1 completion)*
- [x] [02-01](phases/02-authoring-and-learning/02-01-PLAN.md) — Prepare and verify the guarded Phase 2 schema.

**Wave 2** *(requires Wave 1)*
- [x] [02-02](phases/02-authoring-and-learning/02-02-PLAN.md) — Prove a reviewed text course from draft to badge.

**Wave 3** *(requires Wave 2)*
- [x] [02-03](phases/02-authoring-and-learning/02-03-PLAN.md) — Expand the professor workspace, review, and revisions.

**Wave 4** *(requires Wave 3)*
- [x] [02-04](phases/02-authoring-and-learning/02-04-PLAN.md) — Expand catalogue, bookmarks, enrollment, and study.

**Wave 5** *(requires Wave 4)*
- [x] [02-05](phases/02-authoring-and-learning/02-05-PLAN.md) — Complete assessments and the diagnostic history.

**Wave 6** *(requires Wave 5)*
- [x] [02-06](phases/02-authoring-and-learning/02-06-PLAN.md) — Complete student and professor progress and automatic verification.

**Wave 7** *(requires Wave 6)*
- [ ] [02-07](phases/02-authoring-and-learning/02-07-PLAN.md) — Verify the integrated Phase 2 scope and evidence. [Human verification pending](phases/02-authoring-and-learning/02-HUMAN-UAT.md)

**Cross-cutting constraints:** Recheck current access and ownership, enforce pinned-version and authoritative evidence rules, apply the exact hosted migration approval boundary, and distinguish labelled fixtures from content-dependent acceptance.

**UI hint**: yes

**Milestone gates**: [OI-009](../OPEN_ITEMS.md#oi-009), [OI-011](../OPEN_ITEMS.md#oi-011), and [OI-012](../OPEN_ITEMS.md#oi-012) precede relevant content testing and course/assessment publication; [OI-010](../OPEN_ITEMS.md#oi-010) precedes diagnostic publication and diagnostic/recommendation acceptance. [OI-001](../OPEN_ITEMS.md#oi-001) gates readiness interpretation, not the ability to implement count-based grading. [OI-017](../OPEN_ITEMS.md#oi-017) covers the shared authoring/assessment/learning implementations. Use labelled fixtures where permitted; never supply guessed course policies.

### Phase 3: Files and processing

**Goal**: Professors can offer private video lessons and turn supported documents into reviewable source content without losing saved work.
**Depends on**: Phase 2
**Requirements**: FR-COURSE-02, FR-COURSE-03, FR-COURSE-04, NFR-PERF-03
**Success Criteria** (what must be TRUE):

1. Students can navigate published text lessons and use private MP4 lessons with authorised playback and seeking, captions and descriptive transcripts under the enrollment rules; each video is checked against the separate 25 MiB bound.
2. A professor can import readable, scanned, and mixed PDFs, DOCX, and PPTX within the approved document, expansion, text, page/slide, and English OCR limits; unsupported, malformed, or over-limit files receive an explained rejection without changing existing drafts.
3. The owning professor can inspect preserved originals, usable extracted content, available page/slide references, and unreadable-content warnings, correct the content, and explicitly confirm the extraction before later AI course drafting.
4. An accepted authoring job exposes queued/running and terminal status and either delivers reviewable output or an explained bounded failure. Restart, redelivery, stale drafts, cancellation, and permitted non-AI retry do not overwrite newer work; extraction has a five-minute cumulative active bound and every authoring job a ten-minute total deadline.

**Plans**: 6/7 complete across 6 waves (15 tasks). Plan 03-07 records automated coverage and awaits human verification in the reference environment. Extraction admission and fair dispatch are implemented in source. Hosted release and reference verification remain pending. See the [verification summary](phases/03-files-and-processing/03-07-SUMMARY.md), [review resume point](phases/03-files-and-processing/.continue-here.md#resume-point), and [queue verification](../OPEN_ITEMS.md#oi-019).

**Wave 1** *(originally required Phase 2 completion)*

The November 26 review recorded that Phase 3 proceeded on the owner-approved Phase 2 implementation. Plan 02-07 still awaits human verification. [Phase 2 approval](phases/02-authoring-and-learning/02-VERIFICATION.md#disposition)

- [x] [03-01](phases/03-files-and-processing/03-01-PLAN.md) — Prepare and verify the guarded files and jobs schema.

**Wave 2** *(requires Wave 1)*
- [x] [03-02](phases/03-files-and-processing/03-02-PLAN.md) — Verify private upload and original download.

**Wave 3** *(requires Wave 2)*
- [x] [03-03](phases/03-files-and-processing/03-03-PLAN.md) — Prove one readable PDF from upload to confirmed extraction.

**Wave 4** *(requires Wave 3)*
- [x] [03-04](phases/03-files-and-processing/03-04-PLAN.md) — Prove cancellation, deadlines, retry, and restart recovery.
- [x] [03-05](phases/03-files-and-processing/03-05-PLAN.md) — Publish and study a private video lesson with accessible media.

**Wave 5** *(requires both Wave 4 plans)*
- [x] [03-06](phases/03-files-and-processing/03-06-PLAN.md) — Support the approved import formats and preserve reviewed source provenance.

**Wave 6** *(requires Waves 4 and 5)*
- [ ] [03-07](phases/03-files-and-processing/03-07-PLAN.md) — Verify integrated media, import, and recovery evidence. [Human and reference verification pending](phases/03-files-and-processing/03-07-SUMMARY.md#human-and-reference-acceptance)

**Cross-cutting constraints:** Recheck current access and file or draft entitlement at each operation. Preserve originals, version pins, confirmations, and prior outcomes. Apply the exact hosted migration approval and use scoped fixtures for the end-to-end checks. Use `ponytail` throughout implementation. [Phase 3 decisions](phases/03-files-and-processing/03-CONTEXT.md#user-decisions) · [Validation strategy](phases/03-files-and-processing/03-VALIDATION.md)

**UI hint**: yes

**Milestone gates**: [OI-016](../OPEN_ITEMS.md#oi-016) precedes real private asset use; [OI-019](../OPEN_ITEMS.md#oi-019) precedes queued recovery acceptance; [OI-020](../OPEN_ITEMS.md#oi-020) precedes representative imports. [OI-025](../OPEN_ITEMS.md#oi-025) and [OI-026](../OPEN_ITEMS.md#oi-026) supply import/media evidence before their acceptance or demonstration use. [OI-005](../OPEN_ITEMS.md#oi-005) supplies applicable reference measurement conditions. AI remains subject to the Phase 4 spending prerequisite even if independently implemented earlier.

### Phase 4: AI and learning paths

**Goal**: Students can receive, understand, accept, follow, and revise grounded paths while professors use reviewed AI drafts under enforced spending controls.
**Depends on**: Phases 1–3; completed diagnostic and published catalogue before recommendation generation
**Requirements**: FR-ROLE-01, FR-ROLE-03, FR-PROFILE-01, FR-PROFILE-02, FR-COURSE-05, FR-ASSESS-02, FR-PATH-01, FR-PATH-02, FR-PATH-03, FR-PATH-04, FR-PATH-05, FR-PATH-06, FR-PATH-07, FR-PATH-08, FR-DIAG-01, FR-DIAG-03, FR-COURSE-07, FR-LEARN-03, FR-LEARN-06, FR-DEMO-01, NFR-PERF-02
**Success Criteria** (what must be TRUE):

1. After a completed diagnostic, a student can request an explained recommendation grounded in edited interests, distinct claimed skills, latest completed diagnostic/course evidence, and verified completions. Missing evidence stays unknown, low results guide support, and catalogue gaps never invent courses. Requests acknowledge within one second, target a validated result within thirty seconds at p95, and expose failure/retry by sixty seconds without replacing saved paths.
2. Malformed graphs, duplicate nodes, unavailable or invented course/version/evidence references, missing prerequisites, invalid sequence, and cycles are rejected before preview. Each of the twelve specialisations has a usable example path with actual reviewed lessons, assessments, and valid prerequisites.
3. A student can preview and explicitly accept a valid current revision, reopen its equivalent diagram and course list in a later session, see shared progress and availability, and open courses. The student's scoped conversation is available on reentry under current access. Explanations and follow-ups about a course use the displayed revision and its authorised evidence. Stale catalogue context refuses acceptance. A changed version for a new enrollment requires the specified confirmation.
4. A student can request and accept replacements or delete a path while retaining enrollments, attempts, progress, completions, and badges. Alternatives from a different focus remain previews until explicitly accepted, and saving a preference is a separate student choice. Administrators can manage permitted accounts/content and inspect/archive paths with recorded reasons, while ownership checks prevent unrelated access and moderation cannot silently approve a replacement.
5. After inspecting, correcting as needed, and confirming extraction, the owning professor selects **Generate draft**. The worker uses one paid request with the confirmed material and source references to draft editable course details, lessons and assessment questions together. The professor reviews lessons and answer keys separately before explicit publication. The professor can reopen the draft's scoped conversation or apply or dismiss a targeted lesson or question proposal. Stale proposals and invalid, stale, incomplete, or failed generated output preserve saved work. Each AI workflow requires controlled live integration evidence before acceptance. [Approved Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8)

**Plans**: TBD. AI authoring and recommendations remain pending implementation. Planning, fixture-based path validation, and spending control work can begin where independent. The AI authoring plan should account for the outstanding [upload](../OPEN_ITEMS.md#oi-016), [queue verification](../OPEN_ITEMS.md#oi-019), and [extraction correction](../OPEN_ITEMS.md#oi-020) work.
**UI hint**: yes

**Milestone gates**: [OI-021](../OPEN_ITEMS.md#oi-021) is a hard prerequisite before ANY paid generation, including authoring: enforce complete-request counts/output caps, current pricing, exact atomic reservations, phase ceilings, disabled automatic paid retries, one paid attempt per job, and actual/unresolved reconciliation. The shared ledger stays in eCSkwela; routine eCSkwela-test AI uses mocks. [OI-018](../OPEN_ITEMS.md#oi-018) precedes path acceptance tests; [OI-027](../OPEN_ITEMS.md#oi-027) supplies live AI evidence after controls and inputs. [OI-001](../OPEN_ITEMS.md#oi-001), [OI-009](../OPEN_ITEMS.md#oi-009), [OI-010](../OPEN_ITEMS.md#oi-010), and [OI-011](../OPEN_ITEMS.md#oi-011) gate their readiness/content/publication uses. [OI-002](../OPEN_ITEMS.md#oi-002) must be settled before collecting research-evaluation evidence. Recheck earlier diagnostic, versioning, learning, and access criteria across saved-path workflows.

### Phase 5: Evaluation and demonstration

**Goal**: Evaluators can reproduce the integrated prototype and assess its technical, demonstration, and educational outcomes from recorded evidence.
**Depends on**: Phases 1–4; required measurement conditions, review scope, and actual participants for their respective acceptance claims
**Requirements**: FR-DEMO-02, NFR-SEC-01, NFR-SEC-02, NFR-SEC-03, NFR-SEC-04, NFR-SEC-05, NFR-PERF-01, NFR-PERF-04, NFR-UX-01, NFR-UX-02, NFR-MAINT-01, NFR-MAINT-02, NFR-MAINT-03
**Success Criteria** (what must be TRUE):

1. Evaluators can follow the administrator, professor, and student journeys and all twelve usable example paths with clearly identified sample content, accounts, mocks, and replays. Faculty feedback identifies only examples/versions actually reviewed; unperformed activities and unmet targets remain visible and unverified.
2. Recorded reference-environment measurements include failures and show usable core pages within three seconds for at least 95% of visits and ordinary reads/writes within one second at p95. Recommendation and authoring bounds are also rechecked; missing conditions or measurements cannot count as a pass.
3. Complete core workflows pass applicable WCAG 2.2 A/AA automated and manual keyboard/screen-reader checks, including media and equivalent course lists, and remain usable in agreed mobile layouts. At least eight of ten actual participants independently find a recommendation, open its next course, and locate progress; absent participants/results leave this target unverified.
4. Role/ownership integration checks prove current restrictions, revoked sessions, identity verification, administrator MFA, private files, safe untrusted content, protected keys/minimum AI disclosure, and append-only administrative reasons/audit records across server, database, and file boundaries.
5. A maintainer can reproduce application/worker setup, identify shared rule owners and stored versions, and run the required static/build and critical valid/invalid/concurrent checks, including recovery and history preservation. The authoritative AI ledger demonstrates budget refusal and reconciled or conservatively held costs within released phase ceilings and the total $5 allocation, with demonstration funds preserved.

**Plans**: TBD
**UI hint**: yes

**Milestone gates**: [OI-024](../OPEN_ITEMS.md#oi-024) precedes technical/demo readiness; [OI-005](../OPEN_ITEMS.md#oi-005) precedes measurements under [OI-028](../OPEN_ITEMS.md#oi-028) and [OI-029](../OPEN_ITEMS.md#oi-029). [OI-030](../OPEN_ITEMS.md#oi-030) follows applicable readiness/rubric/faculty arrangements; [OI-031](../OPEN_ITEMS.md#oi-031) requires actual participants and conditions. [OI-027](../OPEN_ITEMS.md#oi-027) precedes AI acceptance/rehearsal. Reproduce setup and rehearsals under [OI-022](../OPEN_ITEMS.md#oi-022); keep technical completion, demonstration readiness, and educational evaluation separate. No missing evidence becomes a passing default.

## Cross-phase obligations and gates

[OPEN_ITEMS.md](../OPEN_ITEMS.md) owns all outstanding-work statuses, responsibilities, and exact milestone conditions. References below sequence its existing gates; they do not create a second status register or block independent work.

- **Start now:** Arrange [readiness interpretation OI-001](../OPEN_ITEMS.md#oi-001), [evaluation rubric OI-002](../OPEN_ITEMS.md#oi-002), [faculty OI-007](../OPEN_ITEMS.md#oi-007), and [ten actual participants OI-008](../OPEN_ITEMS.md#oi-008) early. Agree [OI-005 measurement conditions](../OPEN_ITEMS.md#oi-005) early enough to prepare fixtures and before acceptance measurements. Readiness interpretation and research instruments wait for their own decisions; independent technical work can continue.
- **From the first protected feature:** Enforce all security obligations, current access/live sessions/MFA, validation, minimum disclosure, administrative audit, and safe recovery at every relevant server/data/file entry point. Phase 5 owns final cross-workflow NFR acceptance; it is not permission to defer enforcement. Extend checks when private files, worker jobs, grading, and paths are added.
- **From the first persistent write:** Shared rule owners, migrations/constraints, atomic repeat protection, immutable versions, saved-draft guards, history retention, critical tests, accessibility, and mobile behaviour apply incrementally. Phase 2 delivers reviewed diagnostics/retakes, versioned courses, progress, and badges before recommendations exist. Phase 4 owns final acceptance of FR-DIAG-01, FR-DIAG-03, FR-COURSE-07, FR-LEARN-03, and FR-LEARN-06 because their full criteria also require recommendation or saved-path integration; those assignments do not postpone their Phase 2 behavior. Recheck Phase 3 media/imports and Phase 4 shared progress, moderation, and evidence, and never mark a full requirement passed while an integration condition is unverified.
- **Before publication:** Prepare/review OI-009 through OI-012 for their specific lessons, diagnostic, mappings, policies, and questions. Missing passing, attempt, required lesson/assessment, or feedback settings block the affected publication rather than receiving defaults. Manual courses and labelled fixtures can precede imported/AI authoring.
- **Before any paid generation:** Implement OI-021 and its supporting precision/ledger operations before paid course drafting, assessment drafting, or recommendations. Preserve one real eCSkwela ledger across environments, $0.50 testing and $0.50 reserved demo ceilings, and the $4 held unless the owner releases it within the $5 allocation. Current price/allowance must be established, complete input/output bounded, automatic paid retries disabled, and uncertain reservations retained. [OI-006](../OPEN_ITEMS.md#oi-006) is conditional before any additional service cost; it does not authorise one.
- **Before AI acceptance:** File and worker support and confirmed extraction precede combined lesson and assessment generation. Separate lesson and answer-key reviews and complete policies precede explicit publication. A completed reviewed diagnostic at any score and valid published courses precede recommendations. OI-027 supplies successful live evidence for every AI workflow; mock/replay fixtures do not establish it.
- **Before acceptance claims:** Record applicable OI-024 through OI-031 evidence under the source conditions. Include failures, timeouts, untested accessibility criteria, and missing participants; no readiness, quality, pricing, or technical result is assumed from approval.
- **Deferred scope:** [OI-032](../OPEN_ITEMS.md#oi-032) and [OI-033](../OPEN_ITEMS.md#oi-033) do not block prototype development. Preserve approved prototype history; do not infer purge permission, production operations, or a future release promise.

Independent schema/rule/fixture/spending work can proceed before later phases where dependencies allow. Formal ownership remains exactly as listed; source-defined gates control publication, live use, and acceptance.

## Progress

Execution order: 1 → 2 → 3 → 4 → 5. As of 2026-11-26, 27 of 29 defined plans are complete and one of five phases is closed.

| Phase | Plans Complete | Status | Completed |
| --- | --- | --- | --- |
| 1. Foundation and access | 15/15 | Complete | 2026-11-21 |
| 2. Authoring and learning | 6/7 | Implementation approved, human verification pending | - |
| 3. Files and processing | 6/7 | Implemented, review fixes and human verification pending | - |
| 4. AI and learning paths | 0/TBD | Ready for planning and independent fixture work | - |
| 5. Evaluation and demonstration | 0/TBD | Integrated release and evaluation pending | - |

**Coverage:** 56/56 formal requirements mapped exactly once. Phase 1's isolated verification is recorded. Formal acceptance and release evidence follow the applicable requirements and open items.
