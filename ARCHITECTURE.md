# eCSkwela architecture

**Status:** Approved logical architecture, Next.js frontend/backend, and Node.js/TypeScript worker.

**Last updated:** 2026-11-21

## Purpose and scope

eCSkwela uses a modular backend, a presentation layer, and a background worker within a single repository. The backend is responsible for enforcing authoritative business rules. A relational database stores structured records, while private object storage holds uploaded files.

This architecture provides the technical foundation for the prototype defined in [GOALS.md](GOALS.md) and [REQUIREMENTS.md](docs/REQUIREMENTS.md). These documents remain the authoritative sources for product outcomes, scope, expected behaviour, and acceptance criteria. This document defines the system's architectural structure, component boundaries, ownership of business rules, and high-level interactions.

The supporting technical documents provide more detailed specifications:

- [TECH_STACK.md](docs/TECH_STACK.md) documents technology selections and their rationale.
- [DATA_MODEL.md](docs/DATA_MODEL.md) defines entities, relationships, constraints, and database migrations.
- [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) describes detailed workflows, interfaces, contracts, and failure handling.
- The [ADR index](#architectural-decision-records) links individual architectural decisions and documents their context and consequences.

Approved technical definitions are recorded in their owning documents. [OPEN_ITEMS.md](OPEN_ITEMS.md) is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work; each entry identifies its affected milestone.

These technical decisions clarify how the prototype will be implemented without changing the original product goals, requirements, or acceptance criteria.

## Architectural shape

The backend is a modular monolith: its business components form one application with shared rule implementations. The presentation layer handles user interaction and displays backend results. Lengthy imports, OCR, and AI generation run through a separate worker from the same repository.

Next.js hosts the presentation layer and modular TypeScript backend in one application. React and Tailwind CSS support the presentation layer. Supabase provides Postgres, Auth, private Storage, and Queues. The separate Node.js/TypeScript worker remains in the same repository and imports shared backend rule implementations. Supabase Queues supplies job delivery.

```mermaid
flowchart TD
    Users[Students, professors, administrators] --> Presentation

    subgraph Repository[One repository]
        Presentation[Next.js and React presentation]
        Backend[Next.js modular backend]
        Worker[Node.js and TypeScript worker]
        Presentation -->|Protected operations and status requests| Backend
        Backend -->|Authorised results| Presentation
    end

    Backend -->|Structured records and queued jobs| Database[(Supabase Postgres records and queues)]
    Backend -->|Authorised file operations| Files[Private Supabase Storage]
    Backend -->|Identity verification| Identity[Supabase Auth]
    Worker -->|Work records, status, and results| Database
    Worker -->|Source files and processing outputs| Files
    Worker -->|Minimum task context| OpenAI[OpenAI API]
```

The diagram shows the approved prototype architecture. The planned integrated demonstration runs Next.js and the worker on the development machine, using hosted Supabase and live OpenAI access.

- [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) records the approved identity, current-session, private-file, and job-recovery interactions.
- Remaining delivery dependencies and evidence are tracked in [OPEN_ITEMS.md](OPEN_ITEMS.md).

Isolated database tests use the separate hosted `eCSkwela-test` project. Development and demonstration use `eCSkwela`; target references and observed versions are owned by TECH_STACK.md.

- A local Supabase/Docker stack is excluded for the development machine. Separate database environments do not create separate OpenAI spending allocations.

## Major components and rule ownership


| Component                        | Responsibilities and authoritative rules                                                                                                                                                                                                     | Requirement references                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Accounts and access              | Registration applications, approval, account status, roles, identity workflows, profiles, interests, and self-reported skills. Owns shared access decisions; each protected operation applies the relevant role and ownership checks.        | FR-AUTH-01–06, FR-ROLE-01–04, FR-PROFILE-01–02              |
| Courses and authoring            | Catalogue, editable drafts, lessons, course versions, source references, course review, publication checks, and course moderation. Publication consumes assessment review and policy readiness from diagnostics and assessments.             | FR-COURSE-01–07                                             |
| Diagnostics and assessments      | Shared baseline diagnostics, question and assessment versions, protected answer keys, topic mappings, reviewed assessment policies, attempts, authoritative grading, and topic results. Owns grading and assessment review readiness.        | FR-DIAG-01–03, FR-ASSESS-01–04                              |
| Learning records                 | Enrollment, bookmarks, lesson progress, prerequisite completion checks, verified course completion, badges, and student and professor progress views. Owns completion eligibility and the completion record from which the badge is derived. | FR-LEARN-01–06                                              |
| Recommendations and paths        | Recommendation evidence preparation, catalogue grounding, graph validation, explanations, preview, explicit acceptance, saved paths, requested revisions, deletion, and path moderation. Owns the graph contract and its validation rules.   | FR-PATH-01–08                                               |
| Shared processing infrastructure | Document extraction and OCR execution, AI integration, persisted job status, processing limits, usage tracking, and shared spending controls. Produces processing results for the responsible business component to validate and use.        | FR-COURSE-03–05, FR-ASSESS-02, NFR-PERF-02–04, NFR-MAINT-03 |


These are responsibility boundaries, not separate services. Administrative actions use the relevant component's rules and produce the audit records required by NFR-SEC-05.

## Source layout

Start in [src/app](src/app) for a URL or in [src/features](src/features) for a workflow. Routes compose features for a role. A student and a professor can reach the same rule through different routes.

| Directory | What lives here |
| --- | --- |
| [accounts](src/features/accounts) | Current access checks, sign-in and MFA, registration and application review, profile settings. |
| [courses](src/features/courses) | Published catalogue and course details, professor draft editing and publication, source import review. Shared course read, form and mutation helpers sit at the feature root. |
| [assessments](src/features/assessments) | Assessment authoring and policy, questions, attempt actions and results, baseline diagnostics. |
| [learning](src/features/learning) | Bookmarks and enrollment, pinned lesson study, completion, badges and professor progress views. |
| [application shell](src/app/_components), [UI primitives](src/components/ui), [global styles](src/styles) | The shell composes account identity and navigation. Shared fields and controls serve all features. Feature-specific CSS modules sit beside their components. |
| [infrastructure](src/infrastructure) | Supabase clients and generated schema types, private file adapters and format inspection, processing contracts and CPU coordination. |
| [worker](worker), [migrations](supabase/migrations), [scripts](scripts) | Node queue consumer and extraction threads, chronological database history, operator and release commands. |

For example, a profile edit enters through the [settings page](src/app/(account)/settings/profile/page.tsx). The [profile feature](src/features/accounts/profile) contains the form, schema, Server Action, database operation and unit tests. An assessment submission enters through [attempt actions](src/features/assessments/attempts/actions.ts), calls the existing transactional RPC, and the [learning progress view](src/features/learning/progress/student-progress.server.ts) consumes the stored result.

## Foundation and access in Phase 1

The Next.js application contains registration and email callbacks, applicant status, administrator application review, role entry pages, and account settings. The accounts modules handle profile, application, and password workflows. The access modules verify identity and use database functions to read current account and session state. The session proxy handles cookie refresh. See [accounts](src/features/accounts), [access](src/features/accounts/access), and the [protected-operation boundary](docs/SYSTEM_DESIGN.md#protected-operation-boundary).

Supabase Auth owns the identity, session, and factor records. Postgres owns role and approval decisions, enforces the applicable grants and row-level security, and commits each application decision with its audit event. Trusted administrator provisioning uses the owner-operated command and the same protected records. See the [identity record catalogue](docs/DATA_MODEL.md#identity-and-personalisation) and [administrator provisioning](scripts/provision-trusted-administrator.ts).

The demo release workflow checks hosted Auth and the release schema before packaging the source for the same commit. The verified commit is the reference for a separate promotion of a staged demo build. See the [demo release workflow](.github/workflows/demo-release.yml) and [testing standards](docs/standards/TESTING.md#results-and-ci).

## Shared rules and trust boundaries

The planned worker will call the same backend business rules as the web application. Assessment submission uses the grading implementation owned by diagnostics and assessments, and completion uses the implementation owned by learning records. The presentation layer may explain these rules but cannot supply authoritative grades, completion claims, or permissions.

The database enforces structural integrity through access restrictions, relational constraints, uniqueness, and transactional guarantees. Backend services own application-specific business rules, including grading, completion, and graph validation. Database constraints support these operations without introducing independent implementations of application-level rules.

Protected server, data, and file operations enforce current role, ownership, and account status. Account restrictions affect the next protected operation, including requests from an existing session. Administrator operations require MFA. Role assignment remains separate from user-editable profiles. Identity verification and administrator approval are separate checks. See FR-AUTH-01–04 and NFR-SEC-01–02.

Uploads and generated content are untrusted input. The backend validates and sanitises them before use. Answer keys, private student records, credentials, and privileged operations remain restricted to authorised workflows. AI requests contain only necessary context; recommendation context excludes protected answer keys and unnecessary identifying information. See NFR-SEC-03–04.

OpenAI provides draft content and recommendations. Backend validation and the required human decisions govern publication and path acceptance. AI output cannot assign roles, publish courses, override grades, mark courses complete, or issue badges.

## Persistence and historical records

The relational database stores account, application, access, and audit records through the Phase 1 migrations. The approved model also defines course and assessment versions, attempts and results, learning records, versioned path graphs, processing jobs, and AI usage. Badges are read-only representations of verified completion records. See the [data model](docs/DATA_MODEL.md) and [database implementation status](OPEN_ITEMS.md#oi-014).

Private Supabase Storage holds imported originals and other uploaded files. Structured records retain the ownership and source references needed to associate files with their authorised workflows. [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) defines authenticated file delivery and the document/video boundaries; upload bookkeeping and transfer configuration require implementation and verification.

Course progress and achievements belong to the student and course, independently of saved paths. Recommendations read that shared learning evidence. Enrollments remain attached to the course version the student started; new enrollments use the current published version.
Course revisions preserve the versions associated with existing results; diagnostic retakes preserve prior attempts and use the latest completed result for new recommendations. Path revisions, deletion, and moderation preserve the history required by FR-COURSE-07, FR-DIAG-03, FR-LEARN-03–06, and FR-PATH-06–08.

## Background processing and recovery

The backend persists application job records and delivers work through Supabase Queues so processing can continue independently of the requesting page. Application records own user-visible status and results; queue metadata governs delivery. The interface retrieves status through authorised backend operations. Results remain reviewable drafts or validated previews until the required professor or student action.

Imports, OCR, and AI generation preserve saved drafts, accepted paths, and learning records through failure and recovery. The worker shares backend rule implementations. Separate recommendation and authoring lanes isolate CPU-heavy work; [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits) owns their concurrency, claiming, deadline, and recovery contracts.

[REQUIREMENTS.md](docs/REQUIREMENTS.md#performance-and-budget) owns performance acceptance criteria. [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) owns approved spending controls, while [TECH_STACK.md](docs/TECH_STACK.md#ai-pricing-and-verification-baseline) owns the selected model and historical pricing baseline. Delivery status and evidence are tracked in [OPEN_ITEMS.md](OPEN_ITEMS.md).

## Presentation responsibilities

The presentation layer provides the authorised student, professor, and administrator journeys. Saved path diagrams and their equivalent course lists display the same stored sequence and learning evidence. Backend rules remain authoritative across these views. Accessibility and mobile behaviour follow NFR-UX-01–02.

## Architectural decision records

ADRs preserve the history of one architectural decision, its alternatives, and its consequences. The context owners above retain current component, data, workflow, and technology definitions. An ADR's Accepted status means the decision was approved; it does not claim implementation or runtime verification.

Use `ADR-[three-digit ID]-[lowercase-hyphenated-title].md`. Each record contains status, date, context, decision, alternatives, consequences, and references. A later changed decision receives a new ADR that supersedes the earlier record while preserving its original rationale.


| ID  | Accepted decision                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------ |
| 001 | [Use a Next.js modular monolith](docs/adr/ADR-001-nextjs-modular-monolith.md)                               |
| 002 | [Run processing in a separate queued worker](docs/adr/ADR-002-separate-queued-worker.md)                    |
| 003 | [Use Supabase as the managed data platform](docs/adr/ADR-003-supabase-managed-platform.md)                  |
| 004 | [Keep one application profile per Auth identity](docs/adr/ADR-004-one-profile-per-auth-identity.md)         |
| 005 | [Preserve immutable published course versions](docs/adr/ADR-005-immutable-published-course-versions.md)     |
| 006 | [Derive badges from verified completion](docs/adr/ADR-006-completion-derived-badges.md)                     |
| 007 | [Store canonical path graphs relationally](docs/adr/ADR-007-canonical-relational-path-graphs.md)            |
| 008 | [Check current access on every protected operation](docs/adr/ADR-008-check-current-access-per-operation.md) |
| 009 | [Use one authoritative AI spending ledger](docs/adr/ADR-009-shared-ai-spending-ledger.md)                   |
| 010 | [Use an isolated hosted test project](docs/adr/ADR-010-hosted-isolated-test-project.md)                     |


## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](OPEN_ITEMS.md), with responsible roles and the milestones each item must precede.

Production deployment and operational service guarantees remain outside this prototype's scope. The approved component ownership, shared backend rules, persisted status, and history protections remain the architectural baseline.
