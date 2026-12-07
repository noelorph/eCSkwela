# eCSkwela open items

**Last reviewed:** 2026-11-26

## Purpose and use

This is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work. Approved definitions remain in their owning documents; this register does not reopen them or replace acceptance criteria. An approved design is not evidence that it has been implemented or verified.

IDs are stable and must not be renumbered when status or classification changes. Update status and resolution/evidence references here. Unassigned means responsibility has not been established; a named role is used only where the existing specifications identify it.

Each item's milestone is its affected dependency, not a blanket stop on development. Arrange readiness/evaluation decisions and faculty/student participation early. Approved implementation and clearly labelled fixture-based work can proceed where independent; publication, live use, and acceptance claims wait for their own required inputs and evidence.

Statuses are Open, Awaiting input, Pending, Conditional, or Deferred. Conditional work applies only if its triggering proposal occurs. Deferred work is outside the prototype commitment. Milestones are planned boundaries, not claims that testing, review, or acceptance has succeeded. The original demonstration target was November 27, 2026. The total OpenAI allocation remains $5, with controls defined in SYSTEM_DESIGN.md.

## Register

### OI-001

**Readiness interpretation**

- **Class:** Decision needed
- **Outstanding item:** Agree how reviewed diagnostic and course-topic results indicate readiness gaps and support needs, without turning claims into assessed evidence or reopening the approved evidence-selection rules.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#recommendation-evidence)
- **Must precede:** Early: before implementing readiness interpretation or evaluating recommendation relevance.

### OI-002

**Evaluation rubric**

- **Class:** Decision needed
- **Outstanding item:** Agree the adviser-required evaluation rubric and instruments alongside the existing acceptance criteria; define what the collected evidence can support.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** Early: before finalising educational/usability evaluation instruments or collecting research-evaluation evidence.

### OI-003

**Email delivery arrangement**

- **Class:** Verification pending
- **Outstanding item:** Verify the demo project's sender, free allocation, and callback templates, and record actual confirmation, resend, and password-recovery receipt and link behaviour for the release. Apply OI-015, OI-022, and OI-023 to the affected checks. Any additional-cost proposal requires OI-006.
- **Status:** Pending
- **Responsible:** Unassigned
- **Decision/evidence:** The 2026-11-19 `eCSkwela-test` run received signup, resend, and recovery emails at one authorised Gmail mailbox from the verified Resend domain on the approved free arrangement. Signup and resend arrived in Spam and recovery arrived in the Inbox. The delivered links were exercised against the test callbacks in Chromium. See the [live email evidence](.planning/phases/01-foundation-and-access/01-09-SUMMARY.md) and [approved email arrangement](docs/TECH_STACK.md#authentication-email-arrangement).
- **Demo evidence:** The Phase 1 release gate passed its Auth and callback configuration checks on 2026-11-21 UTC and packaged `eb1f2bd197de143a1ba173b486f7130aacf0a0a9`. The 2026-11-27 UTC run also passed the hosted Auth and schema gate at `0fa1cfe`. Actual receipt and use of links sent by the demo project remain unverified. See the [Phase 1 run](https://github.com/noelorph/eCSkwela/actions/runs/44923017658) and the [November 27 run](https://github.com/noelorph/eCSkwela/actions/runs/45942329384).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#identity-verification-and-recovery)
- **Must precede:** Before completing email-dependent authentication workflows and their live acceptance checks.

### OI-004

**MFA recovery and reset procedure**

- **Class:** Implementation pending
- **Outstanding item:** Factor reset is unavailable under the owner's NO-GO decision. Any future factor-reset implementation requires supported revocation and independent proof that all target sessions are absent before reset, followed by a new owner GO. The selected recovery procedure requires in-person identity verification, fresh sign-in and TOTP verification, and protected audit evidence.
- **Status:** Pending
- **Responsible:** Project owner for manual identity verification and recovery authorisation; implementation and verification remain unassigned.
- **Decision/evidence:** The owner selected NO-GO after the hosted spike verified that both known fixture sessions were denied following global sign-out. The probes covered those two sessions, and the spike stopped before factor deletion. See the [Phase 1 recovery outcome](.planning/phases/01-foundation-and-access/01-11-SUMMARY.md) and [selected procedure](.planning/phases/01-foundation-and-access/01-CONTEXT.md#administrator-workflow).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#administrator-mfa)
- **Must precede:** Before completing administrator authentication and recovery workflows or their acceptance checks.

### OI-005

**Acceptance measurement conditions**

- **Class:** Decision needed
- **Outstanding item:** Define reference devices, browsers, network conditions, workloads, sampling, mobile layouts, and timing/accessibility measurement methods within the approved environment arrangement.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#performance-and-budget)
- **Must precede:** Before acceptance measurements; agree early enough to prepare fixtures and evaluation tasks.

### OI-006

**Additional paid services**

- **Class:** Decision needed
- **Outstanding item:** Obtain a project-owner decision for any service cost outside the approved OpenAI allocation. This is conditional on proposing such a cost, not a requirement to add a service.
- **Status:** Conditional
- **Responsible:** Project owner
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before incurring any additional service cost.

### OI-007

**Faculty review arrangements**

- **Class:** Content or human input needed
- **Outstanding item:** Confirm reviewer availability, the examples and versions to be reviewed, review scope, and scheduling so feedback can inform corrections. Attendance alone does not establish coverage.
- **Status:** Awaiting input
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** Arrange early, before planned faculty review and the demonstration content freeze.

### OI-008

**Student participation arrangements**

- **Class:** Content or human input needed
- **Outstanding item:** Arrange actual usability participants, availability, scheduling, and tasks under NFR-UX-02. Functional test accounts do not replace the required participants.
- **Status:** Awaiting input
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** Arrange early, before usability evaluation; do not wait until the final demonstration.

### OI-009

**Reviewed demonstration lesson inventory and mappings**

- **Class:** Content or human input needed
- **Outstanding item:** Prepare original lessons for the twelve usable example paths and obtain review of topic, specialisation, and prerequisite mappings; shared foundations may serve several paths.
- **Status:** Awaiting input
- **Responsible:** Project team (preparation); professor (review)
- **Owning document:** [GOALS.md](GOALS.md#scope)
- **Must precede:** Before relevant content-dependent testing and course publication.

### OI-010

**Shared reviewed diagnostic content**

- **Class:** Content or human input needed
- **Outstanding item:** Supply the shared baseline questions, reviewed keys and topic coverage, and identify the published assessment/version to use. Coordinate interpretation with OI-001.
- **Status:** Awaiting input
- **Responsible:** Project team (preparation); professor (review)
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#recommendation-evidence)
- **Must precede:** Before diagnostic publication and diagnostic/recommendation acceptance testing.

### OI-011

**Course-specific policy values**

- **Class:** Content or human input needed
- **Outstanding item:** Supply required lessons and assessments, passing percentages, attempt rules, and answer-feedback release values for each course version under the approved policy contract; do not invent defaults.
- **Status:** Awaiting input
- **Responsible:** Professor
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#completion-and-assessment-policies)
- **Must precede:** Before each relevant course version is published and its grading/completion acceptance tests are evaluated.

### OI-012

**Reviewed course assessments**

- **Class:** Content or human input needed
- **Outstanding item:** Supply and review course questions, keys, explanations, topic mappings, and applicable lesson references. Video assessments remain manually authored; role-test review and independent faculty evidence remain distinct.
- **Status:** Awaiting input
- **Responsible:** Professor
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#course-authoring-and-review)
- **Must precede:** Before relevant assessment/course publication and content-dependent acceptance testing.

### OI-013

**Package pinning and test-tool setup**

- **Class:** Implementation pending
- **Outstanding item:** Pin the remaining approved integration dependencies when introduced and extend the configured suites for the later prototype workflows.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Zod, Vitest, Playwright, axe, and the document extraction dependencies are pinned. The repository has unit, hosted integration, local document integration, and Chromium suites. The Phase 1 setup verified Supabase CLI `3.2.0`. See the [tooling summary](.planning/phases/01-foundation-and-access/01-01-SUMMARY.md), [test configuration](vitest.config.mts), and [parser evidence](.planning/phases/03-files-and-processing/03-06-SUMMARY.md).
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before using affected integrations or running their configured checks.

### OI-014

**Executable database design**

- **Class:** Implementation pending
- **Outstanding item:** Implement the remaining prototype schema, constraints, indexes, grants and RLS, scoped transactional operations, and exact spending precision under the approved model. Verify the applicable release migration history and effective access rules on the intended targets.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** On 2026-11-26, the 32 source migration IDs at `c995af6` matched the `eCSkwela-test` ledger through `20261124184104`. The demo ledger contained the 13 Phase 1 IDs through `20261121041442`. The 2026-11-25 handoff records the generated public types matching the isolated test target at `5840a1b`. See the [source migrations](supabase/migrations), [repair verification](.planning/phases/03-files-and-processing/.continue-here.md#verification-at-the-pause), and [Phase 1 demo release run](https://github.com/noelorph/eCSkwela/actions/runs/44923017658).
- **Later evidence at `17f8908`:** A read-only comparison matched all 32 source migration IDs on both `eCSkwela-test` and demo `eCSkwela` through `20261124184104`. Read-only catalog checks confirmed `course_versions`, `enrollments`, `processing_jobs`, `extraction_runs`, and the private `private-course-files` bucket on both targets. A newer release commit needs its own migration comparison. Effective access and runtime compatibility for the intended release remain subject to verification. See the [source migrations](supabase/migrations) and [November 27 release run for `0fa1cfe`](https://github.com/noelorph/eCSkwela/actions/runs/45942329384).
- **Owning document:** [DATA_MODEL.md](docs/DATA_MODEL.md#migrations-and-version-history)
- **Must precede:** Before persistent-data workflows and hosted migration/permission integration tests.

### OI-015

**Authentication and access workflows**

- **Class:** Implementation pending
- **Outstanding item:** Reconcile the current Supabase client composition with the approved `@supabase/server` role and apply the shared error response and request-reference contract consistently across account operations. Verify the revised account workflows on the release commit. Email delivery and factor reset follow their respective gates in OI-003 and OI-004.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Phase 1 verification covered the redesigned access workflows at `897a734`. The repair handoff records later hosted and Chromium regressions for applicant decisions, session recovery, and name validation. The subsequent feature-folder checkout needs release-commit verification. See [Phase 1 verification](.planning/phases/01-foundation-and-access/01-VERIFICATION.md) and the [repair evidence](.planning/phases/03-files-and-processing/.continue-here.md#evidence-by-fix).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#protected-operation-boundary)
- **Must precede:** Before authentication/access workflows are complete and before their security acceptance checks; partial implementation can proceed.

### OI-016

**Private assets and safe content delivery**

- **Class:** Implementation pending
- **Outstanding item:** Bound aggregate concurrent upload intake and retained private Storage. Verify the existing file delivery and media controls on the intended release and complete the representative media checks under OI-026.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Phase 3 verified private originals, authorised range reads, saved media associations, recovery controls, and safe rendering of lesson and transcript content using isolated fixtures. See the [private transfer summary](.planning/phases/03-files-and-processing/03-02-SUMMARY.md), [video summary](.planning/phases/03-files-and-processing/03-05-SUMMARY.md), and [outstanding upload finding](.planning/phases/03-files-and-processing/.continue-here.md#resume-point).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#private-file-delivery)
- **Must precede:** Before real document/media use and file-access or playback acceptance testing.

### OI-017

**Authoring, assessment, and learning workflows**

- **Class:** Implementation pending
- **Outstanding item:** Complete the four Phase 2 manual verification checks and verify the workflows on the intended release. Real publication and grading acceptance depend on the reviewed content and policies in OI-009 through OI-012. In Phase 4, implement an authorised administrator action to archive or unpublish a course, require a reason, and record an audit event. Verify the action directly for permitted and denied callers, inspect its audit record, and check availability in the catalogue and saved paths while preserving learning history. Saved-path progress remains part of Phase 4 integration. See [FR-COURSE-07](docs/REQUIREMENTS.md#fr-course-07-revisions-and-moderation) and [NFR-SEC-05](docs/REQUIREMENTS.md#nfr-sec-05-administrative-audit-records).
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** The owner approved the Phase 2 implementation on 2026-11-22. The recorded fixture runs cover draft and version guards, grading and attempts, enrollment, progress and derived badges. The 2026-11-25 handoff records later targeted fixes and checks. See [Phase 2 verification](.planning/phases/02-authoring-and-learning/02-VERIFICATION.md), [human verification](.planning/phases/02-authoring-and-learning/02-HUMAN-UAT.md), and [Phase 4 scope](.planning/ROADMAP.md#phase-4-ai-and-learning-paths).
- **Course availability evidence:** The administrator routes support application review. The `setCourseAvailability` fixture uses privileged SQL to set a course to `archived` or `unpublished`. The learner tests exercise access and history after those fixture changes. Verification of the administrator action and audit trail remains pending. See the [administrator routes](src/app/admin), [course authoring fixture](tests/support/course-authoring-fixtures.ts), and [student learning integration tests](tests/integration/student-learning.test.ts).
- **Pending verification:** Verify the course editor's working copy, save, and preview behaviour on the hosted test target and intended release. See the [course editor working-tree notes](docs/SYSTEM_DESIGN.md#course-editor-working-copy-and-preview).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#course-authoring-and-review)
- **Must precede:** Before the relevant role workflows, publication, and learning acceptance tests.

### OI-018

**Recommendation and saved-path workflows**

- **Class:** Implementation pending
- **Outstanding item:** Implement evidence preparation, graph schemas and validation, relational serialisation, preview/acceptance, catalogue-conflict handling, revisions/moderation, and equivalent diagram/list views.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#learning-path-graph-contract-version-1)
- **Must precede:** Before recommendation and saved-path workflow acceptance testing.

### OI-019

**Queue and worker configuration**

- **Class:** Verification pending
- **Outstanding item:** Verify extraction admission, dispatch and recovery on the intended hosted release and under the reference workloads in OI-028. Phase 4 owns recommendation scheduling and AI authoring within the approved worker design.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Commit [`cdf94ba`](https://github.com/noelorph/eCSkwela/commit/cdf94bae2cc54f45e459bcd4e3a80cf21259b6c6) implements one non-expired queued or running extraction job per professor and two project-wide. Automatic transient retries rejoin at the queue tail under the original job and timing budgets. See the [admission and dispatch migration](supabase/migrations/20261206022535_limit_extraction_admission_and_dispatch.sql) and the [integration case for shared admission and retry ordering](tests/integration/phase-03-schema.test.ts#L103). Earlier isolated runs exercised worker restart, cancellation, and status recovery. See the [recovery summary](.planning/phases/03-files-and-processing/03-04-SUMMARY.md).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits)
- **Must precede:** Before queued-processing and recovery acceptance tests.

### OI-020

**Extraction and OCR integration**

- **Class:** Implementation pending
- **Outstanding item:** Make an exact retry of a committed extraction correction recover its saved result after a lost response. Verify the implemented parser and OCR across representative inputs and resource conditions under OI-025 and OI-028.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** The parser processes supported formats with local English OCR, reports warnings, and preserves originals and available source references. The hosted fixture run exercised all five document variants through the real worker. See the [extraction and provenance summary](.planning/phases/03-files-and-processing/03-06-SUMMARY.md) and [outstanding review finding](.planning/phases/03-files-and-processing/.continue-here.md#resume-point).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#import-limits-and-extraction-review)
- **Must precede:** Before representative import testing and real imported-source authoring.

### OI-021

**AI integration and spending enforcement**

- **Class:** Implementation pending
- **Outstanding item:** Implement the selected Responses integration, complete-request token counting, output bounds, disabled automatic paid retries, exact reservations/rounding, phase ceilings, actual/unresolved usage reconciliation, and clearly labelled mocks/replays. Decide which approved conversation follow-ups require a paid call and apply the same limits and one paid attempt per job to any such call. [Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8) · [Spending controls](https://github.com/noelorph/eCSkwela/issues/20)
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement)
- **Must precede:** Before any paid AI generation; coordinate database precision with OI-014 and live verification with OI-027.

### OI-022

**Reproducible environment and fixtures**

- **Class:** Implementation pending
- **Outstanding item:** Stage a compatible application, worker, and schema for the intended demo release. Verify their effective project configuration and callbacks, and prepare reproducible demonstration seeds. Keep credentials outside Git.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Phase 3 exercised the app and worker against the isolated target. The Phase 1 release workflow packaged `eb1f2bd` on 2026-11-21 UTC. On 2026-11-27 UTC, the gate passed its hosted Auth, migration ID, and targeted Auth and recovery schema checks and uploaded the source archive for `0fa1cfe0f8bec82060c1b439f657eb696a61555b`. Deployment of the audited `17f8908` checkout and integrated app and worker rehearsal remain unverified. See the [local setup](README.md#local-application), [Phase 3 recorded runs](.planning/phases/03-files-and-processing/03-07-SUMMARY.md#recorded-runs), [Phase 1 run](https://github.com/noelorph/eCSkwela/actions/runs/44923017658), and [November 27 run](https://github.com/noelorph/eCSkwela/actions/runs/45942329384).
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted end-to-end testing and demonstration rehearsal.

### OI-023

**Hosted environment readiness and cost coverage**

- **Class:** Verification pending
- **Outstanding item:** Recheck connectivity, target separation, exact migration history, provider versions and configuration, billing plans, and free allocations for the intended release and later services.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** On 2026-11-26, the guarded Auth settings check passed on `eCSkwela-test` at `c995af6`. The ledger comparison for both targets is recorded in [OI-014](#oi-014). The 2026-11-19 [readiness run](.planning/phases/01-foundation-and-access/01-01-SUMMARY.md#evidence) records the earlier provider versions and Free-plan observation. Recheck the applicable configuration and allocations for the intended release.
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted integration tests or service use that could incur cost; OI-006 governs any additional paid service.

### OI-024

**Static checks and critical behaviour**

- **Class:** Verification pending
- **Outstanding item:** Run and record applicable lint/type/build checks, critical valid/invalid/concurrent tests, complete role journeys, setup reproduction, and history/recovery checks required by NFR-MAINT-01 through NFR-MAINT-03.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** On 2026-11-26 at `c995af6` with Node.js `24.22.1` and npm `11.19.1`, `npm run lint`, `npm run typecheck`, and `npm run build` passed. `npm run test:unit` passed 229 tests. `npm exec --no -- vitest run --project document-integration` passed 13 local parser cases. The hosted workflow and Chromium runs used earlier snapshots and labelled fixtures. See the [Phase 1 verification](.planning/phases/01-foundation-and-access/01-VERIFICATION.md), [Phase 2 runs](.planning/phases/02-authoring-and-learning/02-07-SUMMARY.md#verification-runs), and [Phase 3 runs](.planning/phases/03-files-and-processing/03-07-SUMMARY.md#recorded-runs). The integrated release still needs cumulative verification and the [release and test fixes](.planning/phases/03-files-and-processing/.continue-here.md#resume-point).
- **Earlier Phase 1 evidence:** The planning state recorded 41 unit, 10 hosted integration, and 24 Chromium tests passing across the full and targeted runs, with a production build through Playwright. That run covered fixes to request-time headers, role retention after rejected registration, and axe isolation for the rejected applicant. A separate Chromium journey checked the restricted screen before administrator MFA and the profile Save action at 200% CSS content zoom. See the [Phase 1 handoff](.planning/phases/01-foundation-and-access/.continue-here.md) and [UI evidence](.planning/phases/01-foundation-and-access/01-12-UI-EVIDENCE.md).
- **Later evidence at `17f8908`:** Lint and typecheck passed. With loopback access, all 385 unit tests and 13 local document extraction tests passed. The Turbopack production build passed on a clean snapshot and in the working checkout after moving aside the compiler cache from the earlier sandbox port errors. All five Chromium smoke tests passed against the clean build with CI's placeholder Supabase settings. Full authenticated workflows and cumulative release verification remain open. See the [smoke setup](docs/standards/TESTING.md#chromium-smoke-tests).
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#maintainability-and-code-readability)
- **Must precede:** Before technical acceptance and demonstration readiness claims.

### OI-025

**Representative import evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify readable, scanned, and mixed PDFs, DOCX/PPTX, source references, unreadable/over-limit cases, cancellation, and resource/deadline behaviour using representative fixtures.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** The isolated fixtures covered native, scanned and mixed PDFs, DOCX, PPTX, supported limits and source review. The real worker ran the five document variants. The Chromium review journey used injected extraction segments. See the [fixture coverage and limits](.planning/phases/03-files-and-processing/03-06-SUMMARY.md).
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#course-authoring-and-imports)
- **Must precede:** Before supported-import acceptance is marked passed; measurement conditions follow OI-005.

### OI-026

**Media and rendering evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify private-video playback and seeking, captions/transcripts/visual descriptions, safe Markdown rendering, and authorised file delivery in the reference browsers.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** The isolated Phase 3 video checks covered authorised play and seeking, captions, descriptive transcript, both retry controls, and safe rendering with synthetic clips. See the [video verification](.planning/phases/03-files-and-processing/03-05-SUMMARY.md).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#private-video-lessons)
- **Must precede:** Before media/rendering acceptance and use of the prepared demonstration material.

### OI-027

**Controlled live AI, quality, and cost evidence**

- **Class:** Verification pending
- **Outstanding item:** Obtain successful live evidence for each AI workflow within the approved controls. Record the actual model, applicable pricing basis, usage/charges, output quality, refusals/incomplete outcomes, and reconciliation; use the agreed interpretation/rubric.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** After spending enforcement and required inputs are ready; before AI integration acceptance and demonstration rehearsal.

### OI-028

**Performance evidence**

- **Class:** Verification pending
- **Outstanding item:** Measure core pages/operations, recommendations including queue wait, authoring deadlines, failures, and timeouts against the agreed reference workload. Record failures and resource behaviour rather than assuming targets pass.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** The extraction recovery suite exercised the active and total deadlines with controlled database times. Reference workload measurements remain pending. See the [Phase 3 recovery evidence](.planning/phases/03-files-and-processing/03-07-SUMMARY.md#recorded-runs).
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#performance-and-budget)
- **Must precede:** After OI-005; before performance acceptance or performance claims.

### OI-029

**Accessibility and mobile evidence**

- **Class:** Verification pending
- **Outstanding item:** Run automated and manual keyboard/screen-reader checks of complete workflows, equivalent path lists, instructional media, and agreed mobile layouts against the applicable accessibility criteria.
- **Status:** Pending
- **Responsible:** Unassigned
- **Evidence:** Phase 1 owner review and automated browser checks are recorded. Phases 2 and 3 have dated fixture runs covering axe, keyboard focus, and responsive layout. Phase 2 has four pending human checks. Phase 3 still needs its walkthrough in the reference environment, including its media accessibility checks. See [Phase 1 UI evidence](.planning/phases/01-foundation-and-access/01-12-UI-EVIDENCE.md#redesigned-branch), the [Phase 2 worksheet](.planning/phases/02-authoring-and-learning/02-HUMAN-UAT.md), and the [Phase 3 walkthrough](.planning/phases/03-files-and-processing/03-07-SUMMARY.md#human-walkthrough-for-task-2).
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** After OI-005; before accessibility/mobile acceptance claims.

### OI-030

**Actual faculty feedback**

- **Class:** Verification pending
- **Outstanding item:** Collect and record feedback only for the examples and versions actually reviewed, using the agreed rubric and stating coverage. Professor-role functional tests do not establish independent academic endorsement.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** After OI-001, OI-002, and OI-007 as applicable; before faculty-validation or educational findings are reported.

### OI-031

**Actual student usability evidence**

- **Class:** Verification pending
- **Outstanding item:** Conduct the specified independent student tasks with actual participants and record results against NFR-UX-02; report unavailable participants or missing results as unverified.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** After participation arrangements and test conditions; before usability acceptance or research conclusions.

### OI-032

**Post-evaluation retention and erasure**

- **Class:** Deferred beyond the prototype
- **Outstanding item:** Agree retention duration, access, and permanent-erasure procedures for after evaluation. The already-approved prototype preservation policy remains authoritative; deferral does not authorise an automatic purge.
- **Status:** Deferred
- **Responsible:** Unassigned
- **Owning document:** [DATA_MODEL.md](docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype)
- **Must precede:** Before post-evaluation disposal or any change to the approved retention policy; not a blanket prerequisite for prototype development.

### OI-033

**Production operations and scaling commitments**

- **Class:** Deferred beyond the prototype
- **Outstanding item:** Consider production deployment, service guarantees, backup/RPO/RTO commitments, and scaling only in a separately authorised scope. This entry does not promise a future production release.
- **Status:** Deferred
- **Responsible:** Unassigned
- **Owning document:** [GOALS.md](GOALS.md#non-goals)
- **Must precede:** Before a separately authorised production/service commitment. Deferred beyond the prototype originally targeted for November 27, 2026.
