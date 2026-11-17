# eCSkwela architecture

**Status:** Approved logical architecture, Next.js frontend/backend, and Node.js/TypeScript worker.

**Last updated:** 2026-11-17

## Purpose and scope

eCSkwela uses a modular backend, a presentation layer, and a background worker within a single repository. The backend is responsible for enforcing authoritative business rules. A relational database stores structured records, while private object storage holds uploaded files.

This architecture provides the technical foundation for the prototype defined in `docs/GOALS.md` and `docs/REQUIREMENTS.md`. These documents remain the authoritative sources for product outcomes, scope, expected behaviour, and acceptance criteria. This document defines the system's architectural structure, component boundaries, ownership of business rules, and high-level interactions.

The supporting technical documents provide more detailed specifications:

- `docs/TECH_STACK.md` documents technology selections and their rationale.
- `docs/DATA_MODEL.md` defines entities, relationships, constraints, and database migrations.
- `docs/SYSTEM_DESIGN.md` describes detailed workflows, interfaces, contracts, and failure handling.
- The ADR index links individual architectural decisions and documents their context and consequences.

The original decision lists in `docs/GOALS.md` and `docs/REQUIREMENTS.md` are preserved. Approved technical decisions that address implementation-related questions are documented in the relevant supporting documents. Any unresolved technical questions remain explicitly identified in this document or their respective owning documents.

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

The diagram shows logical responsibilities with the approved application and data products. The initial demonstration runs Next.js and the worker on the development machine, using hosted Supabase and live OpenAI access.   

- `docs/SYSTEM_DESIGN.md` records the approved identity, current-session, private-file, and job-recovery interactions.
- Email-delivery and factor-recovery arrangements and the exact verification environment still require definition.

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

## Shared rules and trust boundaries

Web operations and worker operations call the same backend business rules. For example, assessment submission uses the grading implementation owned by diagnostics and assessments; completion uses the implementation owned by learning records. The presentation layer may explain these rules but cannot supply authoritative grades, completion claims, or permissions.

The database enforces structural integrity through access restrictions, relational constraints, uniqueness, and transactional guarantees. Backend services own application-specific business rules, including grading, completion, and graph validation. Database constraints support these operations without introducing independent implementations of application-level rules.

Protected server, data, and file operations enforce current role, ownership, and account status. Account restrictions affect the next protected operation, including requests from an existing session. Administrator operations require MFA. Role assignment remains separate from user-editable profiles. Identity verification and administrator approval are separate checks. See FR-AUTH-01–04 and NFR-SEC-01–02.

Uploads and generated content are untrusted input. The backend validates and sanitises them before use. Answer keys, private student records, credentials, and privileged operations remain restricted to authorised workflows. AI requests contain only necessary context; recommendation context excludes protected answer keys and unnecessary identifying information. See NFR-SEC-03–04.

OpenAI provides draft content and recommendations. Backend validation and the required human decisions govern publication and path acceptance. AI output cannot assign roles, publish courses, override grades, mark courses complete, or issue badges.

## Persistence and historical records

The relational database stores accounts and application records, course and assessment versions, attempts and results, learning records, versioned path graphs, processing jobs, administrative audit records, and AI usage. 
Approved record definitions, constraints, and retention policies are recorded in `docs/DATA_MODEL.md`. Executable migrations and verification remain implementation work. Badges are read-only representations of verified completion records.

Private Supabase Storage holds imported originals and other uploaded files. Structured records retain the ownership and source references needed to associate files with their authorised workflows. `docs/SYSTEM_DESIGN.md` defines authenticated file delivery and the document/video boundaries; upload bookkeeping and transfer configuration require implementation and verification.

Course progress and achievements belong to the student and course, independently of saved paths. Recommendations read that shared learning evidence. Enrollments remain attached to the course version the student started; new enrollments use the current published version. 
Course revisions preserve the versions associated with existing results; diagnostic retakes preserve prior attempts and use the latest completed result for new recommendations. Path revisions, deletion, and moderation preserve the history required by FR-COURSE-07, FR-DIAG-03, FR-LEARN-03–06, and FR-PATH-06–08.

## Background processing and recovery

The backend persists application job records and delivers work through Supabase Queues so that processing can continue independently of the requesting page. The application job record owns user-visible progress and results; queue metadata governs message delivery. The presentation layer retrieves status through authorised backend operations. Worker results remain reviewable drafts or validated recommendation previews until the required professor or student action occurs.

Imports, OCR, and AI generation expose processing, success, or failure status. Processing failures and retries preserve existing drafts, accepted paths, and learning records. The worker uses the same validation and business-rule owners as other callers. Separate recommendation and authoring lanes use one recommendation slot and one authoring slot, limiting CPU-heavy authoring/OCR to one job at a time. 

- Approved write, delivery, deadline, and recovery behaviour is recorded in `docs/SYSTEM_DESIGN.md`.

Recommendation acknowledgement, result targets, and timeout handling follow NFR-PERF-02. 

- `docs/SYSTEM_DESIGN.md` defines the approved separate import and authoring bounds under NFR-PERF-03. Measurements remain pending.

All paid AI workflows use the shared usage tracking and spending controls. Bounded requests and retries, held funds, and a demonstration reserve must keep total OpenAI testing and demonstration spend within $5. 

- `docs/TECH_STACK.md` owns the model and dated pricing baseline; 
- `docs/SYSTEM_DESIGN.md` owns the approved request limits, phase ceilings, reservations, and reconciliation. Actual costs and enforcement require verification under NFR-PERF-04.

## Presentation responsibilities

The presentation layer provides the authorised student, professor, and administrator journeys. Saved path diagrams and their equivalent course lists display the same stored sequence and learning evidence. Backend rules remain authoritative across these views. Accessibility and mobile behaviour follow NFR-UX-01–02.

## Architectural decision records

ADRs preserve the history of one architectural decision, its alternatives, and its consequences. The context owners above retain current component, data, workflow, and technology definitions. An ADR's Accepted status means the decision was approved; it does not claim implementation or runtime verification.

Use `ADR-[three-digit ID]-[lowercase-hyphenated-title].md`. Each record contains status, date, context, decision, alternatives, consequences, and references. A later changed decision receives a new ADR that supersedes the earlier record while preserving its original rationale.


| ID  | Accepted decision                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------ |
| 001 | [Use a Next.js modular monolith](adr/ADR-001-nextjs-modular-monolith.md)                               |
| 002 | [Run processing in a separate queued worker](adr/ADR-002-separate-queued-worker.md)                    |
| 003 | [Use Supabase as the managed data platform](adr/ADR-003-supabase-managed-platform.md)                  |
| 004 | [Keep one application profile per Auth identity](adr/ADR-004-one-profile-per-auth-identity.md)         |
| 005 | [Preserve immutable published course versions](adr/ADR-005-immutable-published-course-versions.md)     |
| 006 | [Derive badges from verified completion](adr/ADR-006-completion-derived-badges.md)                     |
| 007 | [Store canonical path graphs relationally](adr/ADR-007-canonical-relational-path-graphs.md)            |
| 008 | [Check current access on every protected operation](adr/ADR-008-check-current-access-per-operation.md) |
| 009 | [Use one authoritative AI spending ledger](adr/ADR-009-shared-ai-spending-ledger.md)                   |
| 010 | [Use an isolated hosted test project](adr/ADR-010-hosted-isolated-test-project.md)                     |


## Decisions still required


| Topic                   | Outstanding decision                                                                                                                                                                                                                             | Context owner                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Worker verification     | Implement and test the approved claiming, visibility renewal, deadlines, retries, and recovery using the Node.js/TypeScript worker and Supabase Queues.                                                                                          | SYSTEM\_DESIGN.md                                                                                 |
| Identity operations     | Email-delivery provider/sender, callback configuration, factor recovery/reset, and verification of the approved current-access boundaries. Registration fields and the identity, session, and private-file interaction baseline are approved.    | DATA\_MODEL.md for stored fields; SYSTEM\_DESIGN.md for interactions.                             |
| Tool verification       | Compatible package versions and configuration for the selected content, AI, diagram, extraction, OCR, validation, and test tools.                                                                                                                | TECH\_STACK.md for the baseline; SYSTEM\_DESIGN.md for behaviour.                                 |
| Data implementation     | Executable migrations, access rules, indexes, and verification for the approved record and retention baseline.                                                                                                                                   | DATA\_MODEL.md                                                                                    |
| Operational definitions | Email delivery, factor recovery, professor-supplied policy/content values, exact accounting precision, and implementation evidence. Authoring, learning, private media, recommendation, processing, and spending-control baselines are approved. | SYSTEM\_DESIGN.md for interactions; DATA\_MODEL.md for stored fields.                             |
| Demonstration evidence  | Exact hardware, network, browsers, setup, and verification workload for the approved local application/worker and hosted-service arrangement. Additional paid services remain an explicit decision.                                              | TECH\_STACK.md for the environment baseline; SYSTEM\_DESIGN.md for setup and measurement details. |


Production deployment and operational service guarantees remain outside this release's scope. Runtime choices must preserve the approved component ownership, shared backend rules, persistent processing status, and learning-history protections.