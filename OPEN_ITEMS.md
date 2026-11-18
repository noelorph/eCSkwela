# eCSkwela open items

**Last reviewed:** 2026-11-18

## Purpose and use

This is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work. Approved definitions remain in their owning documents; this register does not reopen them or replace acceptance criteria. An approved design is not evidence that it has been implemented or verified.

IDs are stable and must not be renumbered when status or classification changes. Update status and resolution/evidence references here. Unassigned means responsibility has not been established; a named role is used only where the existing specifications identify it.

Each item's milestone is its affected dependency, not a blanket stop on development. Arrange readiness/evaluation decisions and faculty/student participation early. Approved implementation and clearly labelled fixture-based work can proceed where independent; publication, live use, and acceptance claims wait for their own required inputs and evidence.

Statuses are Open, Awaiting input, Pending, Conditional, or Deferred. Conditional work applies only if its triggering proposal occurs. Deferred work is outside the prototype commitment. Milestones are planned boundaries, not claims that testing, review, or acceptance has succeeded. The demonstration target remains November 26, 2026; the total OpenAI allocation remains $5, with controls defined in SYSTEM_DESIGN.md.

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

- **Class:** Content or human input needed
- **Outstanding item:** Supply and verify a suitable no-cost sender domain with DNS control, configure the selected SMTP transport, and verify confirmation and password-recovery delivery. GitHub Education approval/domain redemption is a possible route, not an established resource. Apply OI-013, OI-015, OI-022, and OI-023 to configuration and live checks; any later additional-cost proposal requires OI-006.
- **Status:** Awaiting input
- **Responsible:** Unassigned
- **Decision/evidence:** Resend's free plan through Supabase Auth custom SMTP and no additional domain/service spend were selected in the [Phase 1 context](.planning/phases/01-foundation-and-access/01-CONTEXT.md#confirmation-and-recovery-emails) and approved for source-document update on 2026-11-18. Selection is not delivery evidence; the arrangement is defined in [TECH_STACK.md](docs/TECH_STACK.md#authentication-email-arrangement).
- **Owning document:** [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#identity-verification-and-recovery)
- **Must precede:** Before completing email-dependent authentication workflows and their live acceptance checks.

### OI-004

**MFA recovery and reset procedure**

- **Class:** Implementation pending
- **Outstanding item:** Establish and prove a supported way to revoke and independently confirm all target sessions absent before any factor reset, then implement and verify the selected trusted-setup recovery operation, fresh sign-in/TOTP verification, and protected administrative audit evidence. Keep reset unavailable until this prerequisite is proved; factor deletion's logout side effect alone does not establish the required ordering. Preserve the current-role, account-status, secret-handling, and access boundaries.
- **Status:** Pending
- **Responsible:** Project owner for manual identity verification and recovery authorisation; implementation and verification remain unassigned.
- **Decision/evidence:** The owner-led, in-person identity-check and session-handling procedure was selected in the [Phase 1 context](.planning/phases/01-foundation-and-access/01-CONTEXT.md#administrator-workflow) and approved for source-document update on 2026-11-18. The owning design defines the procedure; [Phase 1 research](.planning/phases/01-foundation-and-access/01-RESEARCH.md#open-questions) identifies the supported pre-reset revocation mechanism as unresolved. Implementation and acceptance evidence remain outstanding.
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
- **Outstanding item:** Resolve and pin compatible versions of the selected libraries and CLI, and configure the approved unit, integration, browser, and accessibility tools. Retain the approved technology choices.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before using affected integrations or running their configured checks.

### OI-014

**Executable database design**

- **Class:** Implementation pending
- **Outstanding item:** Implement version-controlled migrations, executable schemas, keys, constraints, indexes, grants/RLS, scoped transactional operations, and sufficient exact numeric precision. These are implementation tasks under the approved model.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [DATA_MODEL.md](docs/DATA_MODEL.md#migrations-and-version-history)
- **Must precede:** Before persistent-data workflows and hosted migration/permission integration tests.

### OI-015

**Authentication and access workflows**

- **Class:** Implementation pending
- **Outstanding item:** Compose the selected Supabase libraries and implement registration, confirmation, recovery, MFA, live-session/current-access checks, and administrative audit behaviour. Complete the remaining setup and verification under OI-003 and OI-004 before declaring the affected workflows complete.
- **Status:** Pending
- **Responsible:** Unassigned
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
- **Outstanding item:** Document and configure application/worker launch, secure transport and callbacks, hosted targets, isolated fixture/seed setup, and safe configuration handling without committing credentials.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted end-to-end testing and demonstration rehearsal.

### OI-023

**Hosted environment readiness and cost coverage**

- **Class:** Verification pending
- **Outstanding item:** Verify actual connectivity, target separation, schema readiness, provider versions/configuration, billing plans, and available free allocations. Historical project observations do not establish current readiness.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted integration tests or service use that could incur cost; OI-006 governs any additional paid service.

### OI-024

**Static checks and critical behaviour**

- **Class:** Verification pending
- **Outstanding item:** Run and record applicable lint/type/build checks, critical valid/invalid/concurrent tests, complete role journeys, setup reproduction, and history/recovery checks required by NFR-MAINT-01 through NFR-MAINT-03.
- **Status:** Pending
- **Responsible:** Unassigned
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
- **Must precede:** Before a separately authorised production/service commitment; not required for the November 26, 2026 prototype.
