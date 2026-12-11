# Supporting context

These excerpts record the November 17, 2026 ingestion of seven supporting documents. Link destinations were rebased from the attributed source documents. Use the owning documents for current technology choices and outstanding work. [Technology stack](../../docs/TECH_STACK.md) · [Open items](../../OPEN_ITEMS.md)

## CODING_STANDARDS: Before editing

- source: docs/standards/CODING_STANDARDS.md#before-editing

DATA_5b48b653_START
~~~text
- Read [AGENTS.md](../../AGENTS.md), the affected requirements, and the relevant context owner: [ARCHITECTURE.md](../../ARCHITECTURE.md), [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md), [DATA_MODEL.md](../../docs/DATA_MODEL.md), or [TECH_STACK.md](../../docs/TECH_STACK.md).
- Follow accepted [ADRs](../../ARCHITECTURE.md#architectural-decision-records). Technical context files resolve the original open technology questions; acceptance alone does not prove implementation.
- Before writing Next.js code, read the relevant installed guide under `node_modules/next/dist/docs/`, as AGENTS.md requires. Heed deprecations.
- Find all callers of a changed contract and update affected tests, fixtures, exports, and configuration.
- Reuse existing code and installed dependencies. Ask before adding tools, dependencies, paid services, or configuration outside the authorised scope.
~~~
DATA_5b48b653_END

## CODING_STANDARDS: Names and style

- source: docs/standards/CODING_STANDARDS.md#names-and-style

DATA_7110a69e_START
~~~text
| Item | Convention and example |
| --- | --- |
| Variables, functions, hooks | `camelCase`: `courseVersion`, `gradeAttempt`, `useJobStatus`. |
| Booleans | State a clear condition: `isPublished`, `hasCompletedDiagnostic`, `canEdit`. |
| Components, types, interfaces | `PascalCase`: `CourseCard`, `AssessmentResult`. No `I` prefix for interfaces. |
| Shared fixed constants | `UPPER_SNAKE_CASE` for limits and configuration; local `const` bindings stay camelCase. |
| Files and folders | `kebab-case`: `course-card.tsx`, `grade-attempt.ts`. Preserve framework filenames: `page.tsx`, `layout.tsx`, `route.ts`, `proxy.ts`. |

- Follow [eslint.config.mjs](../../eslint.config.mjs) and existing style: two spaces, double quotes, semicolons, trailing commas. No formatter is configured; avoid unrelated reformatting.
- Preserve [database naming](../../docs/DATA_MODEL.md#database-conventions-and-standards) and SYSTEM_DESIGN.md's JSON contracts. Map representations only when needed.
- Use project terms such as specialisation, diagnostic, and enrollment consistently. Name responsibilities specifically; avoid catch-all `data`, `manager`, and `utils` names.
~~~
DATA_7110a69e_END

## CODING_STANDARDS: Modules and control flow

- source: docs/standards/CODING_STANDARDS.md#modules-and-control-flow

DATA_5da0c46a_START
~~~text
- Keep routes and UI focused on orchestration. Web callers and the worker use the same [business-rule owner](../../ARCHITECTURE.md#major-components-and-rule-ownership).
- Keep helpers and schemas near their owner. Share code for actual callers; avoid empty layers and speculative wrappers.
- Give functions one clear purpose. Prefer guard clauses to deep nesting or compressed expressions. Name policy values and units; use the owning context file's values.
- Separate rule evaluation from database, network, and file effects where practical. Await required work; send lengthy processing to the approved worker.
- Check returned service errors and thrown exceptions. Follow the [error contract](../../docs/SYSTEM_DESIGN.md#error-responses-and-recovery), preserve framework control flow, and retain recovery information. Never report uncertain writes or paid calls as success.
- Comment why a decision is unusual; remove dead code and stale comments. Document temporary limits as `shortcut: <limit>, <when to upgrade>` without weakening requirements.
~~~
DATA_5da0c46a_END

## CODING_STANDARDS: Access, records, and interface behaviour

- source: docs/standards/CODING_STANDARDS.md#access-records-and-interface-behaviour

DATA_d3207ea7_START
~~~text
- Apply the [protected-operation boundary](../../docs/SYSTEM_DESIGN.md#protected-operation-boundary) at every entry point. UI visibility and session refresh do not authorise operations. Exclude privileged modules from browser imports.
- Select permitted response and writable fields explicitly. Protect logs, errors, and AI context under NFR-SEC-02 through NFR-SEC-04.
- Preserve [atomic writes](../../docs/SYSTEM_DESIGN.md#atomic-writes-and-safe-repeats), version guards, and [retention rules](../../docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype) during refactoring.
- Use semantic controls, accessible names, and clear loading, error, and recovery states. Follow NFR-UX-01 and NFR-UX-02 for complete journeys and equivalent path lists.
~~~
DATA_d3207ea7_END

## CODING_STANDARDS: Maintainability and completion

- source: docs/standards/CODING_STANDARDS.md#maintainability-and-completion

DATA_368171c8_START
~~~text
The [maintainability and code readability requirements](../../docs/REQUIREMENTS.md#maintainability-and-code-readability) govern review:

- NFR-MAINT-01: Can a maintainer find each rule owner, trace versions, and reproduce setup?
- NFR-MAINT-02: Do TESTING.md's relevant checks establish the affected critical behaviour?
- NFR-MAINT-03: Do failure and repeat cases preserve saved work and learning records?

Update the owning documentation when behaviour changes. Report checks actually run and unresolved defects.
~~~
DATA_368171c8_END

## CODING_STANDARDS: References

- source: docs/standards/CODING_STANDARDS.md#references

DATA_21bc87c5_START
~~~text
- [Microsoft TypeScript contributor guidelines](https://github.com/microsoft/TypeScript/wiki/Coding-guidelines): names and limited exports; its compiler-specific rules are not adopted wholesale.
- [Google code review guidance](https://google.github.io/eng-practices/review/reviewer/looking-for.html): design, complexity, correctness, and readable changes.
~~~
DATA_21bc87c5_END

## GIT_WORKFLOW: Branches and local work

- source: docs/standards/GIT_WORKFLOW.md#branches-and-local-work

DATA_25f2e8b2_START
~~~text
- Inspect `git status --short`; preserve unrelated work and exclude it from commits. Use an isolated worktree when needed.
- Name branches `<type>/<short-kebab-description>`, such as `fix/completion-race` or `docs/project-standards`. Include the change's necessary tests and documentation.
- With a clean checkout and `origin` configured, begin from the current `main`:

```sh
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c fix/completion-race
```

- Review incoming changes before resolving conflicts. Rebase unpublished work when useful; coordinate before rewriting published history. Never force-push shared/default branches or discard others' edits.
- Follow task authorisation for commits, pushes, PRs, and merges. Repository-setting changes need owner approval.
~~~
DATA_25f2e8b2_END

## GIT_WORKFLOW: Commits

- source: docs/standards/GIT_WORKFLOW.md#commits

DATA_c5404cd3_START
~~~text
- Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `<type>(<optional-scope>): <imperative description>`.
- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`, `chore`. Use a useful scope such as `assessments` or `paths`.
- Describe the resulting behaviour; explain reasons, compatibility effects, and requirement or issue references in the body when needed.
- Mark incompatibility with `!` and a `BREAKING CHANGE:` footer explaining migration. Update callers and preserve required records.

```text
fix(learning): prevent duplicate completion records

Keep concurrent completion requests tied to one verified record.
Refs: FR-LEARN-06
```
~~~
DATA_c5404cd3_END

## GIT_WORKFLOW: Before committing and publishing

- source: docs/standards/GIT_WORKFLOW.md#before-committing-and-publishing

DATA_fbb2c6fe_START
~~~text
1. Review `git diff --stat` and `git diff`; inspect untracked files separately.
2. Run `git diff --check` and applicable [TESTING.md](../../docs/standards/TESTING.md) checks. Check links for documentation-only edits.
3. Stage reviewed paths with `git add -- path/to/file` (replace the example path). Inspect `git diff --cached --stat`, `git diff --cached`, and `git diff --cached --check`.
4. Exclude secrets, sessions, private uploads, build output, and unrelated work. Include `package-lock.json` with authorised dependency changes.
5. When authorised, publish with `git push -u origin HEAD`. Review the complete PR diff against its base.
~~~
DATA_fbb2c6fe_END

## GIT_WORKFLOW: Pull requests and merge

- source: docs/standards/GIT_WORKFLOW.md#pull-requests-and-merge

DATA_6d5fe144_START
~~~text
- Use a Conventional Commit title. Describe the problem and resulting behaviour; link requirement IDs, issues, and ADRs.
- Include check outcomes, unverified checks with reasons, compatibility and data effects, and UI evidence when useful.
- Review against [CODING_STANDARDS.md](../../docs/standards/CODING_STANDARDS.md) and [TYPESCRIPT.md](../../docs/standards/TYPESCRIPT.md). Check [CI status](../../docs/standards/TESTING.md#results-and-ci); a green build does not prove unrun tests passed.
- For migrations, provide SQL, target, access and constraint checks, and preservation evidence under [DATA_MODEL.md](../../docs/DATA_MODEL.md#migrations-and-version-history). Preserve applied migrations; add a new migration for subsequent changes.
- Obtain maintainer review; agents cannot approve on the maintainer's behalf. Record maintainer self-review when no separate reviewer is available.
- Recheck conflict resolutions and material review edits. Merge after relevant checks pass and critical defects are resolved; prefer squash merge when available.
- Delete merged branches when finished. Undo shared changes with a reviewed `git revert`; assess database recovery separately because reverting code does not reverse those effects.
~~~
DATA_6d5fe144_END

## GIT_WORKFLOW: References

- source: docs/standards/GIT_WORKFLOW.md#references

DATA_f7fcff9e_START
~~~text
- [GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow): branches, focused changes, review, and merge.
~~~
DATA_f7fcff9e_END

## OPEN_ITEMS: Purpose and use

- source: OPEN_ITEMS.md#purpose-and-use

DATA_ebbf2d76_START
~~~text
This is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work. Approved definitions remain in their owning documents; this register does not reopen them or replace acceptance criteria. An approved design is not evidence that it has been implemented or verified.

IDs are stable and must not be renumbered when status or classification changes. Update status and resolution/evidence references here. Unassigned means responsibility has not been established; a named role is used only where the existing specifications identify it.

Each item's milestone is its affected dependency, not a blanket stop on development. Arrange readiness/evaluation decisions and faculty/student participation early. Approved implementation and clearly labelled fixture-based work can proceed where independent; publication, live use, and acceptance claims wait for their own required inputs and evidence.

Statuses are Open, Awaiting input, Pending, Conditional, or Deferred. Conditional work applies only if its triggering proposal occurs. Deferred work is outside the prototype commitment. Milestones are planned boundaries, not claims that testing, review, or acceptance has succeeded. The demonstration target remains November 26, 2026; the total OpenAI allocation remains $5, with controls defined in SYSTEM_DESIGN.md.
~~~
DATA_ebbf2d76_END

## OPEN_ITEMS: OI-001

- source: OPEN_ITEMS.md#oi-001

DATA_c330af54_START
~~~text
**Readiness interpretation**

- **Class:** Decision needed
- **Outstanding item:** Agree how reviewed diagnostic and course-topic results indicate readiness gaps and support needs, without turning claims into assessed evidence or reopening the approved evidence-selection rules.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#recommendation-evidence)
- **Must precede:** Early: before implementing readiness interpretation or evaluating recommendation relevance.
~~~
DATA_c330af54_END

## OPEN_ITEMS: OI-002

- source: OPEN_ITEMS.md#oi-002

DATA_4bfa93d5_START
~~~text
**Evaluation rubric**

- **Class:** Decision needed
- **Outstanding item:** Agree the adviser-required evaluation rubric and instruments alongside the existing acceptance criteria; define what the collected evidence can support.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** Early: before finalising educational/usability evaluation instruments or collecting research-evaluation evidence.
~~~
DATA_4bfa93d5_END

## OPEN_ITEMS: OI-003

- source: OPEN_ITEMS.md#oi-003

DATA_6eea34b8_START
~~~text
**Email delivery arrangement**

- **Class:** Decision needed
- **Outstanding item:** Choose the email sender/provider and any required domain for the approved confirmation and password-recovery flows. Include any additional cost under OI-006.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#identity-verification-and-recovery)
- **Must precede:** Before completing email-dependent authentication workflows and their live acceptance checks.
~~~
DATA_6eea34b8_END

## OPEN_ITEMS: OI-004

- source: OPEN_ITEMS.md#oi-004

DATA_40cdfa5c_START
~~~text
**MFA recovery and reset procedure**

- **Class:** Decision needed
- **Outstanding item:** Settle the administrator factor-recovery/reset procedure, including authorised identity checks and session handling, while preserving the approved TOTP and access requirements.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#administrator-mfa)
- **Must precede:** Before completing administrator authentication and recovery workflows or their acceptance checks.
~~~
DATA_40cdfa5c_END

## OPEN_ITEMS: OI-005

- source: OPEN_ITEMS.md#oi-005

DATA_c3946391_START
~~~text
**Acceptance measurement conditions**

- **Class:** Decision needed
- **Outstanding item:** Define reference devices, browsers, network conditions, workloads, sampling, mobile layouts, and timing/accessibility measurement methods within the approved environment arrangement.
- **Status:** Open
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#performance-and-budget)
- **Must precede:** Before acceptance measurements; agree early enough to prepare fixtures and evaluation tasks.
~~~
DATA_c3946391_END

## OPEN_ITEMS: OI-006

- source: OPEN_ITEMS.md#oi-006

DATA_37ab0f22_START
~~~text
**Additional paid services**

- **Class:** Decision needed
- **Outstanding item:** Obtain a project-owner decision for any service cost outside the approved OpenAI allocation. This is conditional on proposing such a cost, not a requirement to add a service.
- **Status:** Conditional
- **Responsible:** Project owner
- **Owning document:** [TECH_STACK.md](../../docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before incurring any additional service cost.
~~~
DATA_37ab0f22_END

## OPEN_ITEMS: OI-007

- source: OPEN_ITEMS.md#oi-007

DATA_5cb3eb59_START
~~~text
**Faculty review arrangements**

- **Class:** Content or human input needed
- **Outstanding item:** Confirm reviewer availability, the examples and versions to be reviewed, review scope, and scheduling so feedback can inform corrections. Attendance alone does not establish coverage.
- **Status:** Awaiting input
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** Arrange early, before planned faculty review and the demonstration content freeze.
~~~
DATA_5cb3eb59_END

## OPEN_ITEMS: OI-008

- source: OPEN_ITEMS.md#oi-008

DATA_ee249f24_START
~~~text
**Student participation arrangements**

- **Class:** Content or human input needed
- **Outstanding item:** Arrange actual usability participants, availability, scheduling, and tasks under NFR-UX-02. Functional test accounts do not replace the required participants.
- **Status:** Awaiting input
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** Arrange early, before usability evaluation; do not wait until the final demonstration.
~~~
DATA_ee249f24_END

## OPEN_ITEMS: OI-009

- source: OPEN_ITEMS.md#oi-009

DATA_57ac9369_START
~~~text
**Reviewed demonstration lesson inventory and mappings**

- **Class:** Content or human input needed
- **Outstanding item:** Prepare original lessons for the twelve usable example paths and obtain review of topic, specialisation, and prerequisite mappings; shared foundations may serve several paths.
- **Status:** Awaiting input
- **Responsible:** Project team (preparation); professor (review)
- **Owning document:** [GOALS.md](../../GOALS.md#scope)
- **Must precede:** Before relevant content-dependent testing and course publication.
~~~
DATA_57ac9369_END

## OPEN_ITEMS: OI-010

- source: OPEN_ITEMS.md#oi-010

DATA_1b3d3588_START
~~~text
**Shared reviewed diagnostic content**

- **Class:** Content or human input needed
- **Outstanding item:** Supply the shared baseline questions, reviewed keys and topic coverage, and identify the published assessment/version to use. Coordinate interpretation with OI-001.
- **Status:** Awaiting input
- **Responsible:** Project team (preparation); professor (review)
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#recommendation-evidence)
- **Must precede:** Before diagnostic publication and diagnostic/recommendation acceptance testing.
~~~
DATA_1b3d3588_END

## OPEN_ITEMS: OI-011

- source: OPEN_ITEMS.md#oi-011

DATA_be41ae2d_START
~~~text
**Course-specific policy values**

- **Class:** Content or human input needed
- **Outstanding item:** Supply required lessons and assessments, passing percentages, attempt rules, and answer-feedback release values for each course version under the approved policy contract; do not invent defaults.
- **Status:** Awaiting input
- **Responsible:** Professor
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#completion-and-assessment-policies)
- **Must precede:** Before each relevant course version is published and its grading/completion acceptance tests are evaluated.
~~~
DATA_be41ae2d_END

## OPEN_ITEMS: OI-012

- source: OPEN_ITEMS.md#oi-012

DATA_3f2c7145_START
~~~text
**Reviewed course assessments**

- **Class:** Content or human input needed
- **Outstanding item:** Supply and review course questions, keys, explanations, topic mappings, and applicable lesson references. Video assessments remain manually authored; role-test review and independent faculty evidence remain distinct.
- **Status:** Awaiting input
- **Responsible:** Professor
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#course-authoring-and-review)
- **Must precede:** Before relevant assessment/course publication and content-dependent acceptance testing.
~~~
DATA_3f2c7145_END

## OPEN_ITEMS: OI-013

- source: OPEN_ITEMS.md#oi-013

DATA_f666205d_START
~~~text
**Package pinning and test-tool setup**

- **Class:** Implementation pending
- **Outstanding item:** Resolve and pin compatible versions of the selected libraries and CLI, and configure the approved unit, integration, browser, and accessibility tools. Retain the approved technology choices.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](../../docs/TECH_STACK.md#approved-selections)
- **Must precede:** Before using affected integrations or running their configured checks.
~~~
DATA_f666205d_END

## OPEN_ITEMS: OI-014

- source: OPEN_ITEMS.md#oi-014

DATA_55e3e1c7_START
~~~text
**Executable database design**

- **Class:** Implementation pending
- **Outstanding item:** Implement version-controlled migrations, executable schemas, keys, constraints, indexes, grants/RLS, scoped transactional operations, and sufficient exact numeric precision. These are implementation tasks under the approved model.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [DATA_MODEL.md](../../docs/DATA_MODEL.md#migrations-and-version-history)
- **Must precede:** Before persistent-data workflows and hosted migration/permission integration tests.
~~~
DATA_55e3e1c7_END

## OPEN_ITEMS: OI-015

- source: OPEN_ITEMS.md#oi-015

DATA_4df5a3df_START
~~~text
**Authentication and access workflows**

- **Class:** Implementation pending
- **Outstanding item:** Compose the selected Supabase libraries and implement registration, confirmation, recovery, MFA, live-session/current-access checks, and administrative audit behaviour. Resolve OI-003 and OI-004 before declaring the affected workflows complete.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#protected-operation-boundary)
- **Must precede:** Before authentication/access workflows are complete and before their security acceptance checks; partial implementation can proceed.
~~~
DATA_4df5a3df_END

## OPEN_ITEMS: OI-016

- source: OPEN_ITEMS.md#oi-016

DATA_678eb6ce_START
~~~text
**Private assets and safe content delivery**

- **Class:** Implementation pending
- **Outstanding item:** Implement upload bookkeeping, private Storage access, authenticated file/range delivery, video/caption/transcript associations, and safe Markdown/link/media rendering under the approved contracts.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#private-file-delivery)
- **Must precede:** Before real document/media use and file-access or playback acceptance testing.
~~~
DATA_678eb6ce_END

## OPEN_ITEMS: OI-017

- source: OPEN_ITEMS.md#oi-017

DATA_0a216290_START
~~~text
**Authoring, assessment, and learning workflows**

- **Class:** Implementation pending
- **Outstanding item:** Implement the approved interfaces, executable payload schemas, review/version guards, grading and attempt rules, progress, completion, and derived-badge behaviour through their shared rule owners.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#course-authoring-and-review)
- **Must precede:** Before the relevant role workflows, publication, and learning acceptance tests.
~~~
DATA_0a216290_END

## OPEN_ITEMS: OI-018

- source: OPEN_ITEMS.md#oi-018

DATA_10a0ce84_START
~~~text
**Recommendation and saved-path workflows**

- **Class:** Implementation pending
- **Outstanding item:** Implement evidence preparation, graph schemas and validation, relational serialisation, preview/acceptance, catalogue-conflict handling, revisions/moderation, and equivalent diagram/list views.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#learning-path-graph-contract-version-1)
- **Must precede:** Before recommendation and saved-path workflow acceptance testing.
~~~
DATA_10a0ce84_END

## OPEN_ITEMS: OI-019

- source: OPEN_ITEMS.md#oi-019

DATA_0f5360e4_START
~~~text
**Queue and worker configuration**

- **Class:** Implementation pending
- **Outstanding item:** Configure persisted job delivery and implement the approved worker lanes, claims, renewal, deadlines, retries, restart recovery, status delivery, and stale-result protection.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits)
- **Must precede:** Before queued-processing and recovery acceptance tests.
~~~
DATA_0f5360e4_END

## OPEN_ITEMS: OI-020

- source: OPEN_ITEMS.md#oi-020

DATA_a12bce2d_START
~~~text
**Extraction and OCR integration**

- **Class:** Implementation pending
- **Outstanding item:** Configure the selected parser/OCR integration, English language data and PDF assets, limits, cancellation/resource controls, source references, and extraction confirmation.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#import-limits-and-extraction-review)
- **Must precede:** Before representative import testing and real imported-source authoring.
~~~
DATA_a12bce2d_END

## OPEN_ITEMS: OI-021

- source: OPEN_ITEMS.md#oi-021

DATA_411175b0_START
~~~text
**AI integration and spending enforcement**

- **Class:** Implementation pending
- **Outstanding item:** Implement the selected Responses integration, complete-request token counting, output bounds, disabled automatic paid retries, exact reservations/rounding, phase ceilings, actual/unresolved usage reconciliation, and clearly labelled mocks/replays.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement)
- **Must precede:** Before any paid AI generation; coordinate database precision with OI-014 and live verification with OI-027.
~~~
DATA_411175b0_END

## OPEN_ITEMS: OI-022

- source: OPEN_ITEMS.md#oi-022

DATA_0b8582e6_START
~~~text
**Reproducible environment and fixtures**

- **Class:** Implementation pending
- **Outstanding item:** Document and configure application/worker launch, secure transport and callbacks, hosted targets, isolated fixture/seed setup, and safe configuration handling without committing credentials.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](../../docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted end-to-end testing and demonstration rehearsal.
~~~
DATA_0b8582e6_END

## OPEN_ITEMS: OI-023

- source: OPEN_ITEMS.md#oi-023

DATA_202175ca_START
~~~text
**Hosted environment readiness and cost coverage**

- **Class:** Verification pending
- **Outstanding item:** Verify actual connectivity, target separation, schema readiness, provider versions/configuration, billing plans, and available free allocations. Historical project observations do not establish current readiness.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [TECH_STACK.md](../../docs/TECH_STACK.md#approved-supabase-environments)
- **Must precede:** Before hosted integration tests or service use that could incur cost; OI-006 governs any additional paid service.
~~~
DATA_202175ca_END

## OPEN_ITEMS: OI-024

- source: OPEN_ITEMS.md#oi-024

DATA_62a3b857_START
~~~text
**Static checks and critical behaviour**

- **Class:** Verification pending
- **Outstanding item:** Run and record applicable lint/type/build checks, critical valid/invalid/concurrent tests, complete role journeys, setup reproduction, and history/recovery checks required by NFR-MAINT-01 through NFR-MAINT-03.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#maintainability-and-code-readability)
- **Must precede:** Before technical acceptance and demonstration readiness claims.
~~~
DATA_62a3b857_END

## OPEN_ITEMS: OI-025

- source: OPEN_ITEMS.md#oi-025

DATA_780c1a9c_START
~~~text
**Representative import evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify readable, scanned, and mixed PDFs, DOCX/PPTX, source references, unreadable/over-limit cases, cancellation, and resource/deadline behaviour using representative fixtures.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#course-authoring-and-imports)
- **Must precede:** Before supported-import acceptance is marked passed; measurement conditions follow OI-005.
~~~
DATA_780c1a9c_END

## OPEN_ITEMS: OI-026

- source: OPEN_ITEMS.md#oi-026

DATA_1193881b_START
~~~text
**Media and rendering evidence**

- **Class:** Verification pending
- **Outstanding item:** Verify private-video playback and seeking, captions/transcripts/visual descriptions, safe Markdown rendering, and authorised file delivery in the reference browsers.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#private-video-lessons)
- **Must precede:** Before media/rendering acceptance and use of the prepared demonstration material.
~~~
DATA_1193881b_END

## OPEN_ITEMS: OI-027

- source: OPEN_ITEMS.md#oi-027

DATA_910702f3_START
~~~text
**Controlled live AI, quality, and cost evidence**

- **Class:** Verification pending
- **Outstanding item:** Obtain successful live evidence for each AI workflow within the approved controls. Record the actual model, applicable pricing basis, usage/charges, output quality, refusals/incomplete outcomes, and reconciliation; use the agreed interpretation/rubric.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** After spending enforcement and required inputs are ready; before AI integration acceptance and demonstration rehearsal.
~~~
DATA_910702f3_END

## OPEN_ITEMS: OI-028

- source: OPEN_ITEMS.md#oi-028

DATA_5e2056e1_START
~~~text
**Performance evidence**

- **Class:** Verification pending
- **Outstanding item:** Measure core pages/operations, recommendations including queue wait, authoring deadlines, failures, and timeouts against the agreed reference workload. Record failures and resource behaviour rather than assuming targets pass.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#performance-and-budget)
- **Must precede:** After OI-005; before performance acceptance or performance claims.
~~~
DATA_5e2056e1_END

## OPEN_ITEMS: OI-029

- source: OPEN_ITEMS.md#oi-029

DATA_b1485673_START
~~~text
**Accessibility and mobile evidence**

- **Class:** Verification pending
- **Outstanding item:** Run automated and manual keyboard/screen-reader checks of complete workflows, equivalent path lists, instructional media, and agreed mobile layouts against the applicable accessibility criteria.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** After OI-005; before accessibility/mobile acceptance claims.
~~~
DATA_b1485673_END

## OPEN_ITEMS: OI-030

- source: OPEN_ITEMS.md#oi-030

DATA_21f9c082_START
~~~text
**Actual faculty feedback**

- **Class:** Verification pending
- **Outstanding item:** Collect and record feedback only for the examples and versions actually reviewed, using the agreed rubric and stating coverage. Professor-role functional tests do not establish independent academic endorsement.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#acceptance-evidence)
- **Must precede:** After OI-001, OI-002, and OI-007 as applicable; before faculty-validation or educational findings are reported.
~~~
DATA_21f9c082_END

## OPEN_ITEMS: OI-031

- source: OPEN_ITEMS.md#oi-031

DATA_81180259_START
~~~text
**Actual student usability evidence**

- **Class:** Verification pending
- **Outstanding item:** Conduct the specified independent student tasks with actual participants and record results against NFR-UX-02; report unavailable participants or missing results as unverified.
- **Status:** Pending
- **Responsible:** Unassigned
- **Owning document:** [REQUIREMENTS.md](../../docs/REQUIREMENTS.md#usability-and-accessibility)
- **Must precede:** After participation arrangements and test conditions; before usability acceptance or research conclusions.
~~~
DATA_81180259_END

## OPEN_ITEMS: OI-032

- source: OPEN_ITEMS.md#oi-032

DATA_a542b315_START
~~~text
**Post-evaluation retention and erasure**

- **Class:** Deferred beyond the prototype
- **Outstanding item:** Agree retention duration, access, and permanent-erasure procedures for after evaluation. The already-approved prototype preservation policy remains authoritative; deferral does not authorise an automatic purge.
- **Status:** Deferred
- **Responsible:** Unassigned
- **Owning document:** [DATA_MODEL.md](../../docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype)
- **Must precede:** Before post-evaluation disposal or any change to the approved retention policy; not a blanket prerequisite for prototype development.
~~~
DATA_a542b315_END

## OPEN_ITEMS: OI-033

- source: OPEN_ITEMS.md#oi-033

DATA_0930c135_START
~~~text
**Production operations and scaling commitments**

- **Class:** Deferred beyond the prototype
- **Outstanding item:** Consider production deployment, service guarantees, backup/RPO/RTO commitments, and scaling only in a separately authorised scope. This entry does not promise a future production release.
- **Status:** Deferred
- **Responsible:** Unassigned
- **Owning document:** [GOALS.md](../../GOALS.md#non-goals)
- **Must precede:** Before a separately authorised production/service commitment; not required for the November 26, 2026 prototype.
~~~
DATA_0930c135_END

## ROADMAP: 1. Foundation and access · November 17–18

- source: ROADMAP.md#1-foundation-and-access--november-1718

DATA_00824dd6_START
~~~text
**Milestone:** Each role can securely access its part of the application.

- [ ] Development and isolated test environments are reproducible; automated checks run. ([Tooling](../../OPEN_ITEMS.md#oi-013), [setup](../../OPEN_ITEMS.md#oi-022), [hosted readiness](../../OPEN_ITEMS.md#oi-023))
- [ ] Initial database records and role/ownership protections work. ([Database](../../OPEN_ITEMS.md#oi-014))
- [ ] Registration, approval, sign-in, recovery, administrator MFA, and profile management work. ([Accounts](../../OPEN_ITEMS.md#oi-015))
~~~
DATA_00824dd6_END

## ROADMAP: 2. Authoring and learning · November 19–20

- source: ROADMAP.md#2-authoring-and-learning--november-1920

DATA_9dbd763c_START
~~~text
**Milestone:** A professor publishes a text course; a student studies, passes, and earns a badge.

- [ ] Course authoring, review, publication, revisions, and administrator moderation work. ([Authoring](../../OPEN_ITEMS.md#oi-017))
- [ ] Diagnostics and course assessments produce correctly graded results. ([Assessments](../../OPEN_ITEMS.md#oi-017))
- [ ] Enrollment, saved courses, progress views, prerequisites, completion, and badges work without losing history. ([Learning](../../OPEN_ITEMS.md#oi-017))
~~~
DATA_9dbd763c_END

## ROADMAP: 3. Files and processing · November 21–22

- source: ROADMAP.md#3-files-and-processing--november-2122

DATA_11c70200_START
~~~text
**Milestone:** Professors can use private video and imported documents with recoverable processing.

- [ ] Private video playback, seeking, captions/transcripts, and safe lesson rendering work. ([Assets](../../OPEN_ITEMS.md#oi-016), [media evidence](../../OPEN_ITEMS.md#oi-026))
- [ ] Background jobs show progress and recover safely from failures and restarts. ([Worker](../../OPEN_ITEMS.md#oi-019))
- [ ] Readable, scanned, and mixed PDFs, DOCX, and PPTX support extraction and professor review. ([Imports](../../OPEN_ITEMS.md#oi-020), [import evidence](../../OPEN_ITEMS.md#oi-025))
~~~
DATA_11c70200_END

## ROADMAP: 4. AI and learning paths · November 22–23

- source: ROADMAP.md#4-ai-and-learning-paths--november-2223

DATA_56a0e5a8_START
~~~text
**Milestone:** Students receive explained recommendations and can accept, follow, and revise saved paths.

- [ ] Spending controls protect the $5 allocation before any paid generation. ([AI controls](../../OPEN_ITEMS.md#oi-021))
- [ ] AI course drafting, assessment drafting, and recommendations work with controlled live evidence. ([Live AI](../../OPEN_ITEMS.md#oi-027))
- [ ] Validated paths support preview, explicit acceptance, revisions, deletion, and equivalent diagram/list views. ([Paths](../../OPEN_ITEMS.md#oi-018))
- [ ] All twelve specialisations have usable, reviewed example paths. ([Content](../../OPEN_ITEMS.md#oi-009), [journey evidence](../../OPEN_ITEMS.md#oi-024))
~~~
DATA_56a0e5a8_END

## ROADMAP: 5. Evaluation and demonstration · November 24–25

- source: ROADMAP.md#5-evaluation-and-demonstration--november-2425

DATA_3f01a6bc_START
~~~text
**Milestone:** The integrated prototype is checked, evaluated, and rehearsed.

- [ ] All role journeys and critical security, grading, history, and recovery checks pass. ([Technical evidence](../../OPEN_ITEMS.md#oi-024))
- [ ] Performance, accessibility, and mobile checks are recorded. ([Performance](../../OPEN_ITEMS.md#oi-028), [accessibility](../../OPEN_ITEMS.md#oi-029))
- [ ] Actual faculty feedback and usability results from ten students are recorded. ([Faculty](../../OPEN_ITEMS.md#oi-030), [students](../../OPEN_ITEMS.md#oi-031))
- [ ] Setup and demonstration are rehearsed, with limitations and remaining AI allowance documented. ([Setup](../../OPEN_ITEMS.md#oi-022), [live AI evidence](../../OPEN_ITEMS.md#oi-027))
~~~
DATA_3f01a6bc_END

## ROADMAP: Start now and carry through every phase

- source: ROADMAP.md#start-now-and-carry-through-every-phase

DATA_77ac3cfd_START
~~~text
- Resolve [early decisions and inputs](../../OPEN_ITEMS.md#register) before their affected milestones; independent work can continue.
- Prepare and review lessons, diagnostics, assessment policies, and questions alongside development. ([Content inputs](../../OPEN_ITEMS.md#oi-009))
- Arrange faculty review and ten student participants early. ([Faculty arrangements](../../OPEN_ITEMS.md#oi-007), [student arrangements](../../OPEN_ITEMS.md#oi-008))

Verify each increment as it is built. File/worker support is needed for AI authoring; independent path validation and spending work can start earlier. Report technical completion, demonstration readiness, and educational evaluation separately under [GOALS.md](../../GOALS.md#meaning-of-completion).
~~~
DATA_77ac3cfd_END

## TECH_STACK: Purpose and scope

- source: docs/TECH_STACK.md#purpose-and-scope

DATA_4951faab_START
~~~text
eCSkwela uses Next.js for its frontend and backend, with React, TypeScript, and Tailwind CSS. Supabase provides Postgres, authentication, private file storage, and queued job delivery to a separate Node.js/TypeScript worker. The initial demonstration runs the application and worker locally with hosted Supabase and live OpenAI access.

The selected integrations are officeParser/Tesseract.js for document processing, Zod for runtime schemas, and the OpenAI TypeScript SDK with the Responses API and `gpt-6-luna`. Markdown editor/preview and React Flow/Dagre are the approved lesson and diagram choices. Vitest, Playwright, and axe are the selected verification tools; their selection is not a test result.

This file owns technology selections and their rationale. [ARCHITECTURE.md](../../ARCHITECTURE.md) owns component boundaries and business-rule ownership. [GOALS.md](../../GOALS.md) and [REQUIREMENTS.md](../../docs/REQUIREMENTS.md) own scope and acceptance criteria. [DATA_MODEL.md](../../docs/DATA_MODEL.md) owns entity definitions and migrations; [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) owns detailed interfaces and workflows.

The [ADR index](../../ARCHITECTURE.md#architectural-decision-records) preserves architectural decision history, alternatives, and consequences. This file records the current technology inventory and concise reasons for its fit; it does not independently redefine the historical decisions or workflow policies.
~~~
DATA_4951faab_END

## TECH_STACK: Approved selections

- source: docs/TECH_STACK.md#approved-selections

DATA_3e63da0d_START
~~~text
| Area | Technology | Rationale and responsibility |
| --- | --- | --- |
| Application framework | Next.js | Hosts presentation and the modular backend in one application. Retains the existing scaffold and avoids adding a separate backend web framework. |
| User interface | React | The existing Next.js interface foundation; renders the student, professor, and administrator workflows. |
| Application language | TypeScript | Retains the current application language and supports shared types and backend rule implementations. Runtime validation remains required for untrusted input. |
| Styling | Tailwind CSS | Retains the installed styling foundation. Accessible interaction and visual behaviour remain application responsibilities. |
| Runtime and package management | Node.js 24 and npm 11 | Approved initial environment for the application and worker. Retains the current development toolchain; exact versions must be recorded with verification evidence. |
| Background execution | Node.js with TypeScript | Runs the separate worker in the same repository and allows it to import shared backend validation and business-rule implementations. |
| Job delivery | Supabase Queues (`pgmq`) | Delivers work to the worker through the selected Postgres platform. Application job records separately own user-visible progress, failure, and result status. |
| Document extraction | officeParser | Initial extraction choice for text-readable PDF, DOCX, and PPTX, including available source references and processing warnings. Actual supported-format acceptance requires representative-file tests. |
| OCR | Tesseract.js through officeParser | Initial OCR choice for the required scanned and mixed-content PDFs. Required PDF handling, language data, and OCR assets must be configured and verified with sample files. |
| Runtime schema validation | Zod | Defines reusable schemas for untrusted API inputs and generated JSON. Catalogue checks, prerequisite rules, and cycle detection remain shared backend business rules. |
| Relational database | Supabase Postgres | Stores structured records and supports the approved relationships, access restrictions, uniqueness, and atomic changes. DATA_MODEL.md defines the logical schema; [OI-014](../../OPEN_ITEMS.md#oi-014) tracks its executable implementation. |
| Identity service | Supabase Auth | Provides email confirmation, password recovery, sessions, and administrator TOTP MFA. Application approval, account status, roles, and ownership remain backend-controlled decisions. SYSTEM_DESIGN.md defines current access and live-session checks. |
| Uploaded files | Supabase Storage with private access | Holds imported originals and other uploaded files under the approved role and ownership boundaries. SYSTEM_DESIGN.md defines authenticated Next.js file delivery, matching Storage access policies, and document/video limits; delivery status is tracked in OPEN_ITEMS.md. |
| Cookie sessions | `@supabase/ssr` | Owns cookie-based session management and refresh-token rotation in the Next.js integration. |
| Verified server contexts | `@supabase/server` | Verifies credentials and supplies appropriate server contexts. Identity verification does not replace current account-status, role, ownership, or MFA checks. Privileged access remains restricted to authorised backend work. |
| Data queries | `@supabase/supabase-js` | Provides the selected data-access client. Backend operations and database access restrictions continue to enforce the approved business boundaries. |
| Schema migration tooling | Supabase CLI with version-controlled SQL migrations | Tracks database changes using the selected database platform's tooling. Entity definitions and migration conventions belong in `DATA_MODEL.md`. |
| Text-lesson authoring | Markdown editor with preview | Keeps imported and manually authored lessons editable, including headings, code blocks, and tables. Original files and source references remain separate preserved records. |
| Text-lesson rendering | `react-markdown` with `remark-gfm`, raw HTML disabled | Renders Markdown and tables through the selected React interface. Rendering follows the input, link, media, and content-safety rules in SYSTEM_DESIGN.md. |
| Video lessons | Browser-native video player with private Supabase Storage MP4 files | Reuses the selected storage and authenticated file-delivery boundary. SYSTEM_DESIGN.md owns media limits, authorised range requests, captions, descriptive transcripts, and accessibility requirements. |
| AI integration | Official OpenAI TypeScript SDK (`openai`) and Responses API | Uses the selected TypeScript environment and supports structured outputs for validation with Zod. Requests remain subject to backend business rules and human review. |
| Initial AI model | `gpt-6-luna` | Initial choice for recommendations, course drafting, and text-course assessment drafting within the shared $5 testing and demonstration allocation. Quality, latency, and actual request cost require live verification. |
| Path diagrams | React Flow (`@xyflow/react`) and Dagre (`@dagrejs/dagre`) | Provides interactive course navigation and automatic directed-graph layout. The required equivalent course list uses the same saved path and progress records. Manual graph editing remains outside the scope. |
| Business-rule and integration tests | Vitest | Tests shared backend rules and critical integration behaviour, including authorisation, grading, completion, graph validation, imports, and history preservation. |
| Complete workflow tests | Playwright | Verifies administrator, professor, and student journeys in a real browser. Includes behaviour that unit tests cannot establish. |
| Automated accessibility checks | `@axe-core/playwright` | Adds automated accessibility checks to browser workflows. Manual keyboard and screen-reader checks remain required. |
| Static and build checks | ESLint, TypeScript checks, and the Next.js build | Retains the existing lint and build tools and adds explicit type verification to the required check suite during implementation. |
| Initial demonstration arrangement | Local application and worker; hosted Supabase and live OpenAI | Uses the development machine as the initial demonstration environment. Requires internet access. Services outside OpenAI must stay within available free allocations; any additional paid service requires a separate decision. |
| Isolated database testing | Existing hosted `eCSkwela-test` project | Separate target for migration, permission, and integration tests, with its own data, Auth users, Storage, Queues, and credentials. A local Supabase/Docker stack is excluded. |

Next.js backend operations and the Node.js/TypeScript worker use the component owners in `ARCHITECTURE.md`. Supabase Queues supplies persisted job delivery. Work claiming, visibility timeouts, retry bounds, and duplicate-work protection belong in `SYSTEM_DESIGN.md`; queue delivery does not replace the application job record or its ownership checks.

The selections above are approved design choices. Package presence and advertised library capabilities do not establish runtime correctness or acceptance. [OPEN_ITEMS.md](../../OPEN_ITEMS.md) tracks package/configuration implementation and the required evidence.
~~~
DATA_3e63da0d_END

## TECH_STACK: AI pricing and verification baseline

- source: docs/TECH_STACK.md#ai-pricing-and-verification-baseline

DATA_569a8b56_START
~~~text
The approved 2026-11-16 pricing snapshot recorded Standard short-context text rates for `gpt-6-luna` of $0.10 per million input tokens and $0.50 per million output tokens, with a short-context boundary of 272K input tokens. That boundary is not an application input cap. The [OpenAI pricing documentation](https://developers.openai.com/api/docs/pricing) is the reference for applicable cached-input, cache-write, context, and processing-mode rates. This reconciliation does not refresh that historical snapshot or establish current live pricing; future pricing/usage evidence is tracked in [OI-027](../../OPEN_ITEMS.md#oi-027).

[SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#ai-request-bounds) owns the approved request mode and token bounds; its [spending contract](../../docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) owns phase ceilings, reservations, retries, reconciliation, and the governing $5 allocation. [DATA_MODEL.md](../../docs/DATA_MODEL.md#sources-processing-spending-and-audit) owns the spending records and exact numeric representation. Model or price changes require a valid updated cost basis before paid work; implementation and live evidence are tracked in OPEN_ITEMS.md.

Structured outputs constrain the response shape. The application still handles refusals, incomplete responses, and API errors and validates catalogue and prerequisite rules. Grading, completion, publication, and path acceptance retain their existing owners and review requirements.
~~~
DATA_569a8b56_END

## TECH_STACK: Existing package baseline

- source: docs/TECH_STACK.md#existing-package-baseline

DATA_cfc438af_START
~~~text
These declarations were read from [package.json](../../package.json) on 2026-11-16. The application selections above are approved; this inventory does not independently approve every installed package or its eventual role. Exact dependency resolution remains in [package-lock.json](../../package-lock.json).

| Packages | Declared version |
| --- | --- |
| `next` | `16.4.6` |
| `react`, `react-dom` | `19.3.0` |
| `typescript` | `^5` |
| `tailwindcss`, `@tailwindcss/turbopack` | `4.3.3` |
| `@supabase/supabase-js` | `2.119.0` |
| `@supabase/ssr` | `0.12.7` |
| `@supabase/server` | `1.9.2` |
| `eslint` | `^9` |
| `eslint-config-next` | `16.4.6` |

The repository currently has Supabase browser and server clients and a session-refresh proxy using `@supabase/ssr`. The approved library responsibilities are listed above; [OI-015](../../OPEN_ITEMS.md#oi-015) tracks their composition. The package inventory is not evidence that approval checks, MFA enforcement, database policies, or file permissions have been implemented.

The observed local runtime was Node.js `24.22.1` with npm `11.19.1`. These observations establish the starting environment, not a compatibility or performance result. Exact hardware, operating system, network, browser versions, and measurements must accompany later verification evidence.

A local Supabase stack is excluded for the development machine because of its Docker resource and thermal impact. The approved isolated database target is the existing hosted `eCSkwela-test` project. This constraint does not change the approved local Next.js application and worker with hosted Supabase; OCR and other worker tasks still consume local CPU.
~~~
DATA_cfc438af_END

## TECH_STACK: Approved Supabase environments

- source: docs/TECH_STACK.md#approved-supabase-environments

DATA_ace94628_START
~~~text
| Purpose | Project | Project reference | Region | Observed Postgres version |
| --- | --- | --- | --- | --- |
| Development and demonstration | [eCSkwela](https://supabase.com/dashboard/project/mabcyssdrnklhzvizoof) | `mabcyssdrnklhzvizoof` | `ap-southeast-2` | `17.11.0.019` |
| Isolated database tests | [eCSkwela-test](https://supabase.com/dashboard/project/hoshihrcjuklyyhacktd) | `hoshihrcjuklyyhacktd` | `ap-southeast-2` | `17.12.0.000` |

Project names, references, region, and database versions were observed through the connected Supabase account on 2026-11-16. Both projects reported healthy status. That does not establish schema readiness, application connectivity, or billing-plan verification. Record actual versions again with verification evidence.

Application and worker configuration must select the intended environment and keep its data and credentials separate. Project references identify targets; they are not credentials. Keys and connection secrets do not belong in documentation. The shared $5 OpenAI allocation remains one testing-and-demonstration budget across both environments.
~~~
DATA_ace94628_END

## TECH_STACK: Open items

- source: docs/TECH_STACK.md#open-items

DATA_e6d77607_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. Current tool choices and historical observations above remain the approved baseline, not evidence of completed integrations.
~~~
DATA_e6d77607_END

## TECH_STACK: Technical references

- source: docs/TECH_STACK.md#technical-references

DATA_5a9a8d57_START
~~~text
- [Next.js backend capabilities](https://nextjs.org/docs/app/guides/backend-for-frontend). Implementation must also follow the version-specific guides installed under `node_modules/next/dist/docs/`, as required by `AGENTS.md`.
- [Supabase Postgres](https://supabase.com/docs/guides/database), [Auth](https://supabase.com/docs/guides/auth), and [Storage](https://supabase.com/docs/guides/storage). Product selection does not replace the required application, data, and file access checks.
- [Supabase Queues](https://supabase.com/docs/guides/queues) and [database migrations](https://supabase.com/docs/guides/deployment/database-migrations). Implementation must follow the installed CLI version's supported commands.
- The installed `node_modules/@supabase/server/docs/ssr-frameworks.md` describes composition with `@supabase/ssr`. Its cookie-session and credential-verification responsibilities remain distinct.
- [officeParser extraction and OCR](https://github.com/harshankur/officeParser) and [Tesseract.js scope](https://github.com/naptha/tesseract.js#project-scope). Tesseract.js recognises images; the document-processing integration must handle PDF input before recognition.
- [Zod runtime validation](https://zod.dev/). Schema validation supports, but does not replace, the backend business-rule checks.
- [OpenAI TypeScript SDK](https://github.com/openai/openai-node), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), and [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs). Live integration evidence remains required for each AI workflow.
- [React Flow automatic layout](https://reactflow.dev/learn/layouting/layouting) and [accessibility](https://reactflow.dev/learn/advanced-use/accessibility). Library features support application accessibility work; they do not establish WCAG 2.2 AA conformance by themselves.
- [Next.js testing guidance](https://nextjs.org/docs/app/guides/testing) and [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing). Async Server Component workflows use browser tests; business-rule tests use Vitest.
- [react-markdown](https://github.com/remarkjs/react-markdown) and [remark-gfm](https://github.com/remarkjs/remark-gfm). Raw HTML remains disabled in the selected rendering approach.
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases). Node.js 24 is the selected LTS runtime; delivery and compatibility evidence are tracked in OPEN_ITEMS.md.

Production deployment remains outside the release scope. The framework choice introduces no additional paid-service approval or operational guarantee.
~~~
DATA_5a9a8d57_END

## TESTING: Current commands

- source: docs/standards/TESTING.md#current-commands

DATA_b6f17a27_START
~~~text
Run from the repository root using [TECH_STACK.md's toolchain](../../docs/TECH_STACK.md). Restore lockfile dependencies with `npm ci` during authorised setup.

```sh
npm run lint
npm exec --no -- next typegen
npm exec --no -- tsc --noEmit
npm run build
```

- Run type generation before `tsc`; `src/app/layout.tsx` uses generated helpers. This loads Next.js configuration and writes ignored files.
- Run lint separately from build. Neither proves behavioural correctness.
- Clean builds fetch Geist fonts through `next/font/google`; allow outbound Google Fonts requests as well as npm downloads.
- Only lint and build verification scripts exist. Vitest, Playwright, and axe are approved but unconfigured; dependencies, browser assets, and suites remain pending. `npm test` is unavailable.
~~~
DATA_b6f17a27_END

## TESTING: Proposed test setup

- source: docs/standards/TESTING.md#proposed-test-setup

DATA_e31e86d7_START
~~~text
Tool installation and configuration need a separate approved task. Pin compatible versions, commit the lockfile, and follow installed Next.js testing guides.

- Separate [Vitest projects](https://vitest.dev/guide/cli#project) `unit` and `integration`; exclude Playwright specs. Use Node for backend and worker rules; add a DOM environment only for component tests that need it.
- Point the application and worker at the isolated test environment and configure Playwright's base URL. Run the worker for queued workflows. Prefer a built application for acceptance runs and record development-server use.
- Include `@axe-core/playwright`. Agree reference browsers, hardware, and network conditions before acceptance measurements.

After setup defines those projects:

| Check | Command |
| --- | --- |
| Unit tests | `npm exec --no -- vitest run --project unit` |
| Hosted integration tests | `npm exec --no -- vitest run --project integration` |
| Browser workflows | `npm exec --no -- playwright test` |

`--no` refuses [npm's install prompt](https://docs.npmjs.com/cli/v11/commands/npm-exec/). Report missing tooling or environment configuration as unverified.
~~~
DATA_e31e86d7_END

## TESTING: Test structure and conventions

- source: docs/standards/TESTING.md#test-structure-and-conventions

DATA_0e5cffc1_START
~~~text
- Colocate unit tests as `*.test.ts`/`*.test.tsx`; use `tests/integration/*.test.ts`, `tests/e2e/*.spec.ts`, and `tests/fixtures/` for hosted tests, browser workflows, and samples. Create directories when needed.
- Name the condition and outcome, for example `refuses a stale preview without replacing the accepted path`. Include a requirement ID in the case or suite.
- Arrange, act through the supported interface, and assert results and stored effects. Specify expected values independently of the implementation.
- Add regression cases for bugs when practical. Cover meaningful branches, invalid inputs, and boundaries; trivial prose or formatting edits need no new behavioural tests. No coverage percentage replaces critical cases.
- Isolate cases, control clocks, restore mocks, and clean up fixtures. Mock provider boundaries while exercising real business rules.
- Prefer role and label locators and waiting assertions to fixed sleeps or CSS selectors. Assert observable behaviour.
- Record skipped or flaky cases with a reason and follow-up; preserve initial failures when retries pass.
~~~
DATA_0e5cffc1_END

## TESTING: Hosted environment and fixtures

- source: docs/standards/TESTING.md#hosted-environment-and-fixtures

DATA_55966c78_START
~~~text
- Use hosted `eCSkwela-test` from [TECH_STACK.md](../../docs/TECH_STACK.md#approved-supabase-environments) under [ADR-010](../../docs/adr/ADR-010-hosted-isolated-test-project.md). Do not start a local Supabase/Docker stack.
- Refuse hosted tests or cleanup unless the configured reference matches that target. Follow [migration and fixture rules](../../docs/DATA_MODEL.md#migrations-and-version-history); discover remote-target flags through installed CLI help.
- Separate test credentials, Auth users, Storage, and Queues. Include different owners, restricted accounts, and administrator sessions both with and without MFA. Prove access rules using ordinary clients; use privileged clients only for fixture setup and inspection.
- Isolate fixtures by run and clean up only that run's records. Destructive resets need task authorisation and target verification; preserve demonstration data and the real spending ledger.
- Keep credentials and session state out of Git; inspect logs, traces, and screenshots for private data before sharing.
- Mock AI in routine suites. Live checks follow the [spending and test arrangement](../../docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) and [ADR-009](../../docs/adr/ADR-009-shared-ai-spending-ledger.md); fixture budgets grant no spending permission.
~~~
DATA_55966c78_END

## TESTING: Required critical coverage

- source: docs/standards/TESTING.md#required-critical-coverage

DATA_286b7072_START
~~~text
Cover affected rules with valid, invalid, and concurrent cases under NFR-MAINT-02 and NFR-MAINT-03:

- Access: server, data, and private-file permissions, revoked sessions, MFA, and protected administrative audit records (NFR-SEC-01 through NFR-SEC-05, ADR-008).
- Learning: versioned grading, exact passing boundaries, attempt limits, prerequisites, and duplicate completion protection (FR-ASSESS-01 through FR-ASSESS-04, FR-LEARN-05 and FR-LEARN-06).
- Paths: malformed graphs, catalogue and prerequisite validity, stale acceptance, and equivalent views (FR-PATH-02 through FR-PATH-06).
- Imports: readable, scanned, and mixed PDFs, DOCX/PPTX, limits, unsafe content, provenance, and review invalidation (FR-COURSE-03 through FR-COURSE-07).
- Recovery: worker restart, stale claims and results, duplicate delivery, budget refusal, and one paid attempt per job (NFR-MAINT-03, NFR-PERF-03 and NFR-PERF-04).
- History: revisions, retakes, deletion, and moderation preserve records and derived badges (ADR-005 through ADR-007).
- Journeys: all roles and twelve paths, private-video playback and seeking, mobile layouts, axe checks, and manual keyboard and screen-reader evaluation (FR-DEMO-01, NFR-UX-01 and NFR-UX-02).
~~~
DATA_286b7072_END

## TESTING: Results and CI

- source: docs/standards/TESTING.md#results-and-ci

DATA_1d086ce4_START
~~~text
- Record the commit, commands, target, fixtures, runtime and browser versions, requirement IDs, and pass/fail/unverified outcomes. Include failures and timeouts in performance evidence; use REQUIREMENTS.md's thresholds.
- Each AI workflow needs controlled live integration evidence. Faculty review and usability findings require the activities and participants specified in the requirements.
- [CI workflow](../../.github/workflows/ci.yml) defines the `Checks` job for pull requests and pushes to `main`. It uses Ubuntu, pinned Node.js/npm versions, cached npm downloads, and `npm ci`, then runs the current commands above. New commits cancel superseded runs on the same ref.
- Initial CI needs no project secrets and performs no hosted integration or paid AI checks. Behavioural suites remain pending the test setup above; add them when implemented. Restrict future hosted credentials to trusted runs and keep paid AI outside routine CI.
- After the workflow is committed and pushed, check its first GitHub Actions run. A repository owner must enable Actions if repository policy disables it. To enforce checks before merging, select `Checks` in the `main` branch protection or ruleset after its first run; the workflow alone does not prevent merges.
~~~
DATA_1d086ce4_END

## TESTING: References

- source: docs/standards/TESTING.md#references

DATA_797eedb9_START
~~~text
- [GitLab frontend testing standards](https://docs.gitlab.com/development/testing_guide/frontend_testing/): meaningful assertions, regression tests, and behaviour-focused coverage.
- [Playwright best practices](https://playwright.dev/docs/best-practices) and [accessibility testing](https://playwright.dev/docs/accessibility-testing).
- [Next.js testing guidance](https://nextjs.org/docs/app/guides/testing): use browser tests for async Server Component workflows; use the installed version's guides during setup.
~~~
DATA_797eedb9_END

## TYPESCRIPT: Compiler and modules

- source: docs/standards/TYPESCRIPT.md#compiler-and-modules

DATA_1c137467_START
~~~text
- Write new application and worker code in `.ts`; use `.tsx` when the file contains JSX.
- Preserve [tsconfig.json](../../tsconfig.json), including `strict: true`. Fix errors without weakening checks or enabling `ignoreBuildErrors`.
- Use ES module imports and `import type` for imports used only as types. Prefer named exports; keep default exports where Next.js requires them.
- Use relative imports nearby. The `@/*` alias maps to the repository root: use `@/src/lib/...` for `src/lib`. TypeScript paths do not rewrite runtime imports; verify worker alias support separately.
- Use the installed Next.js route helpers, such as `LayoutProps`, when applicable. Generate framework types before standalone type checking; never hand-edit `next-env.d.ts` or `.next/types`.
~~~
DATA_1c137467_END

## TYPESCRIPT: Types that explain the data

- source: docs/standards/TYPESCRIPT.md#types-that-explain-the-data

DATA_f7886a3d_START
~~~text
- Infer obvious local values and component return types. Declare parameter and return types for exported business operations and shared helpers, including `Promise<T>` for asynchronous results.
- Keep types beside their implementation or schema; export only what callers need. Reuse generated database types once schema/type generation exists.
- Use `type` for unions and aliases, and `interface` for extensible object contracts. Prefer plain data shapes to data-only classes or elaborate generics.
- Represent alternatives with discriminated unions and narrow by their discriminator. Handle every variant; use a `never` check when a switch must remain exhaustive.
- Use optional properties for omitted values and `T | null` for explicit nulls. Preserve provider representations unless a caller needs conversion.
- Use `readonly` and `ReadonlyArray<T>` for inputs callers must not mutate. These checks do not freeze objects at runtime.
- Prefer string literal unions to new enums for serialised states. Use `satisfies` to check an object against a type while retaining its inferred detail.

For example, missing assessment evidence has its own state:

```ts
type TopicEvidence =
  | { status: "unknown" }
  | { status: "assessed"; correctCount: number; questionCount: number };

const missingEvidence = { status: "unknown" } satisfies TopicEvidence;
```
~~~
DATA_f7886a3d_END

## TYPESCRIPT: Runtime boundaries

- source: docs/standards/TYPESCRIPT.md#runtime-boundaries

DATA_8fac09ae_START
~~~text
- Accept untrusted values as `unknown`, including parsed JSON and generated content. Narrow caught errors before reading their properties.
- Derive input types from Zod schemas with `z.infer`; avoid duplicate handwritten types.
- Type annotations, `as`, and `satisfies` do not validate runtime data. Parse at the boundary, then call the responsible backend rules for access, references, and state transitions.
- Do not use `any`, double assertions, non-null assertions, or `@ts-ignore` to hide missing checks. Isolate unavoidable library-typing exceptions with a reason; use `@ts-expect-error` only for a documented, intentional error.
- Validate required environment values before use. Send only authorised, serialisable data across client and JSON boundaries; keep privileged clients server-side.

Zod example (dependency setup pending):

```ts
import { z } from "zod";

const courseReferenceSchema = z.object({
  course_id: z.uuid(),
  course_version_id: z.uuid(),
});

type CourseReference = z.infer<typeof courseReferenceSchema>;

export function parseCourseReference(input: unknown): CourseReference {
  return courseReferenceSchema.parse(input);
}
```

The backend must also verify course/version membership, eligibility, and access. Map parsing failures through [SYSTEM_DESIGN.md's error contract](../../docs/SYSTEM_DESIGN.md#error-responses-and-recovery). Keep its JSON field names.
~~~
DATA_8fac09ae_END

## TYPESCRIPT: References

- source: docs/standards/TYPESCRIPT.md#references

DATA_00e1eeeb_START
~~~text
- [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html): inference, exports, and readable types.
- [MarkText's TYPESCRIPT.md](https://github.com/marktext/marktext/blob/develop/packages/website/content/docs/dev/TYPESCRIPT.md): project conventions and strict-mode examples.
- [TypeScript narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) and [Zod validation and inference](https://zod.dev/basics).
~~~
DATA_00e1eeeb_END
