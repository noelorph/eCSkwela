# eCSkwela open items

**Last reviewed:** 2026-11-21

## Purpose and use

This is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work. Approved definitions remain in their owning documents; this register does not reopen them or replace acceptance criteria. An approved design is not evidence that it has been implemented or verified.

IDs are stable and must not be renumbered when status or classification changes. Update status and resolution/evidence references here. Unassigned means responsibility has not been established; a named role is used only where the existing specifications identify it.

Each item's milestone is its affected dependency, not a blanket stop on development. Arrange readiness/evaluation decisions and faculty/student participation early. Approved implementation and clearly labelled fixture-based work can proceed where independent; publication, live use, and acceptance claims wait for their own required inputs and evidence.

Statuses are Open, Awaiting input, Pending, Conditional, or Deferred. Conditional work applies only if its triggering proposal occurs. Deferred work is outside the prototype commitment. Milestones are planned boundaries, not claims that testing, review, or acceptance has succeeded. The demonstration target remains November 27, 2026; the total OpenAI allocation remains $5, with controls defined in SYSTEM_DESIGN.md.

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
- **Phase 1 evidence** Zod, Vitest, Playwright, and axe are pinned. The repository has separate unit, hosted integration, and Chromium runners. The setup evidence records verification of Supabase CLI `3.2.0`. See the [tooling summary](.planning/phases/01-foundation-and-access/01-01-SUMMARY.md) and [current test commands](docs/standards/TESTING.md#current-commands).
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before using affected integrations or running their configured checks.

### OI-014

**Executable database design**

- **Class:** Implementation pending
- **Outstanding item:** Implement the remaining prototype schema, constraints, indexes, grants and RLS, scoped transactional operations, and exact spending precision under the approved model. Verify the applicable release migration history and effective access rules on the intended targets.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The source ledger at `4c4e2bc` contains 13 migrations for identity, applications, access, audit, administrator provisioning, and recovery. The 2026-11-19 record shows seven applied migrations on `eCSkwela-test`, with hosted checks of foundation grants, RLS, and public schema types. See the [migration ledger](supabase/migrations), [hosted migration summary](.planning/phases/01-foundation-and-access/01-03-SUMMARY.md), and [recorded test history](.planning/STATE.md#session-continuity).
- **Owning document:** [DATA_MODEL.md](docs/DATA_MODEL.md#migrations-and-version-history)
- **Must precede:** Before persistent-data workflows and hosted migration/permission integration tests.

### OI-015

**Authentication and access workflows**

- **Class:** Implementation pending
- **Outstanding item:** Reconcile the current Supabase client composition with the approved `@supabase/server` role and apply the shared error response and request-reference contract consistently across account operations. Verify the revised account workflows on the release commit. Email delivery and factor reset follow their respective gates in OI-003 and OI-004.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The application contains registration and confirmation, application review and status, trusted administrator provisioning and bound-factor challenge, current access, profile and password operations, and current-device sign-out. The recorded cross-role verification predates the later password-session, recovery, and interface changes. See [accounts and access](ARCHITECTURE.md#foundation-and-access-in-phase-1) and the [Phase 1 journey evidence](.planning/phases/01-foundation-and-access/01-12-UI-EVIDENCE.md#verification).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#protected-operation-boundary)
- **Must precede:** Before authentication/access workflows are complete and before their security acceptance checks; partial implementation can proceed.

### OI-016

**Private assets and safe content delivery**

- **Class:** Implementation pending
- **Outstanding item:** Implement upload bookkeeping, private Storage access, authenticated file/range delivery, video/caption/transcript associations, and safe Markdown/link/media rendering under the approved contracts.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#private-file-delivery)
- **Must precede:** Before real document/media use and file-access or playback acceptance testing.

### OI-017

**Authoring, assessment, and learning workflows**

- **Class:** Implementation pending
- **Outstanding item:** Implement the approved interfaces, executable payload schemas, review/version guards, grading and attempt rules, progress, completion, and derived-badge behaviour through their shared rule owners.
- **Status:** Pending
- **Responsible:** Unassigned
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

- **Class:** Implementation pending
- **Outstanding item:** Configure persisted job delivery and implement the approved worker lanes, claims, renewal, deadlines, retries, restart recovery, status delivery, and stale-result protection.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits)
- **Must precede:** Before queued-processing and recovery acceptance tests.

### OI-020

**Extraction and OCR integration**

- **Class:** Implementation pending
- **Outstanding item:** Configure the selected parser/OCR integration, English language data and PDF assets, limits, cancellation/resource controls, source references, and extraction confirmation.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#import-limits-and-extraction-review)
- **Must precede:** Before representative import testing and real imported-source authoring.

### OI-021

**AI integration and spending enforcement**

- **Class:** Implementation pending
- **Outstanding item:** Implement the selected Responses integration, complete-request token counting, output bounds, disabled automatic paid retries, exact reservations/rounding, phase ceilings, actual/unresolved usage reconciliation, and clearly labelled mocks/replays.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement)
- **Must precede:** Before any paid AI generation; coordinate database precision with OI-014 and live verification with OI-027.

### OI-022

**Reproducible environment and fixtures**

- **Class:** Implementation pending
- **Outstanding item:** Reproduce the application setup and secure callback configuration for the intended demo release. Extend launch, isolated fixtures, and demonstration seeds for the worker and later workflows. Keep credentials outside Git.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The repository provides application environment examples, guarded fixture and browser setup, and a demo release workflow that checks `APP_ORIGIN` and the hosted callbacks. See [application setup](README.md#local-application), [test setup](docs/standards/TESTING.md#hosted-environment-and-fixtures), and the [demo release workflow](.github/workflows/demo-release.yml).
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted end-to-end testing and demonstration rehearsal.

### OI-023

**Hosted environment readiness and cost coverage**

- **Class:** Verification pending
- **Outstanding item:** Recheck connectivity, target separation, exact migration history, provider versions and configuration, billing plans, and free allocations for the intended release and later services.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The 2026-11-19 guarded test readiness run recorded Auth connectivity and the isolated hosted target on the Free plan, with Postgres `17.12.0.000` and Auth `v2.198.0`. See the [readiness evidence](.planning/phases/01-foundation-and-access/01-01-SUMMARY.md#evidence). Current test and demo readiness require target-specific results for the release.
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted integration tests or service use that could incur cost; OI-006 governs any additional paid service.

### OI-024

**Static checks and critical behaviour**

- **Class:** Verification pending
- **Outstanding item:** Run and record applicable lint/type/build checks, critical valid/invalid/concurrent tests, complete role journeys, setup reproduction, and history/recovery checks required by NFR-MAINT-01 through NFR-MAINT-03.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The 2026-11-19 working-tree run against `eCSkwela-test` recorded passing lint, type checks, 48 unit tests, and 16 hosted integration tests. A Webpack production build supported the full Chromium run and targeted reruns, with 37 routine browser cases recorded as passing. Verify the subsequent Auth and UI changes on the release commit and extend evidence to the remaining prototype journeys. See the [recorded test results](.planning/phases/01-foundation-and-access/01-12-UI-EVIDENCE.md#verification).
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#maintainability-and-code-readability)
- **Must precede:** Before technical acceptance and demonstration readiness claims.

### OI-025

**Representative import evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify readable, scanned, and mixed PDFs, DOCX/PPTX, source references, unreadable/over-limit cases, cancellation, and resource/deadline behaviour using representative fixtures.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#course-authoring-and-imports)
- **Must precede:** Before supported-import acceptance is marked passed; measurement conditions follow OI-005.

### OI-026

**Media and rendering evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify private-video playback and seeking, captions/transcripts/visual descriptions, safe Markdown rendering, and authorised file delivery in the reference browsers.
- **Status:** Pending
- **Responsible:** Unassigned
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
- **Owning document:** [REQUIREMENTS.md](docs/REQUIREMENTS.md#performance-and-budget)
- **Must precede:** After OI-005; before performance acceptance or performance claims.

### OI-029

**Accessibility and mobile evidence**

- **Class:** Verification pending
- **Outstanding item:** Run automated and manual keyboard/screen-reader checks of complete workflows, equivalent path lists, instructional media, and agreed mobile layouts against the applicable accessibility criteria.
- **Status:** Pending
- **Responsible:** Unassigned
- **Phase 1 evidence** The 2026-11-19 Chromium run recorded axe, keyboard and focus, 320 CSS-pixel reflow, and 200% content zoom checks for the then-current access screens. Representative human review and verification of the redesigned screens are pending. See the [UI evidence](.planning/phases/01-foundation-and-access/01-12-UI-EVIDENCE.md#verification) and [review checkpoint](.planning/phases/01-foundation-and-access/.continue-here.md).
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
- **Must precede:** Before a separately authorised production/service commitment; not required for the November 27, 2026 prototype.
