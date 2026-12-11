# Technical constraints

These excerpts record the November 17, 2026 ingestion of the technical specifications. Link destinations were rebased from the attributed source documents. Use the owning documents for the current technical constraints. [Architecture](../../ARCHITECTURE.md) · [Data model](../../docs/DATA_MODEL.md) · [System design](../../docs/SYSTEM_DESIGN.md)

## ARCHITECTURE: Purpose and scope

- source: ARCHITECTURE.md#purpose-and-scope
- type: protocol
- content:

DATA_e4ff7998_START
~~~text
eCSkwela uses a modular backend, a presentation layer, and a background worker within a single repository. The backend is responsible for enforcing authoritative business rules. A relational database stores structured records, while private object storage holds uploaded files.

This architecture provides the technical foundation for the prototype defined in [docs/GOALS.md](../../GOALS.md) and [docs/REQUIREMENTS.md](../../docs/REQUIREMENTS.md). These documents remain the authoritative sources for product outcomes, scope, expected behaviour, and acceptance criteria. This document defines the system's architectural structure, component boundaries, ownership of business rules, and high-level interactions.

The supporting technical documents provide more detailed specifications:

- [TECH_STACK.md](../../docs/TECH_STACK.md) documents technology selections and their rationale.
- [DATA_MODEL.md](../../docs/DATA_MODEL.md) defines entities, relationships, constraints, and database migrations.
- [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) describes detailed workflows, interfaces, contracts, and failure handling.
- The [ADR index](../../ARCHITECTURE.md#architectural-decision-records) links individual architectural decisions and documents their context and consequences.

Approved technical definitions are recorded in their owning documents. [OPEN_ITEMS.md](../../OPEN_ITEMS.md) is the single register for outstanding decisions, human inputs, implementation, verification, and deferred work; each entry identifies its affected milestone.

These technical decisions clarify how the prototype will be implemented without changing the original product goals, requirements, or acceptance criteria.
~~~
DATA_e4ff7998_END

## ARCHITECTURE: Architectural shape

- source: ARCHITECTURE.md#architectural-shape
- type: protocol
- content:

DATA_d9f46f14_START
~~~text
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

- [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) records the approved identity, current-session, private-file, and job-recovery interactions.
- Remaining delivery dependencies and evidence are tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).

Isolated database tests use the separate hosted `eCSkwela-test` project. Development and demonstration use `eCSkwela`; target references and observed versions are owned by TECH_STACK.md.

- A local Supabase/Docker stack is excluded for the development machine. Separate database environments do not create separate OpenAI spending allocations.
~~~
DATA_d9f46f14_END

## ARCHITECTURE: Major components and rule ownership

- source: ARCHITECTURE.md#major-components-and-rule-ownership
- type: protocol
- content:

DATA_37d253d4_START
~~~text
| Component                        | Responsibilities and authoritative rules                                                                                                                                                                                                     | Requirement references                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Accounts and access              | Registration applications, approval, account status, roles, identity workflows, profiles, interests, and self-reported skills. Owns shared access decisions; each protected operation applies the relevant role and ownership checks.        | FR-AUTH-01–06, FR-ROLE-01–04, FR-PROFILE-01–02              |
| Courses and authoring            | Catalogue, editable drafts, lessons, course versions, source references, course review, publication checks, and course moderation. Publication consumes assessment review and policy readiness from diagnostics and assessments.             | FR-COURSE-01–07                                             |
| Diagnostics and assessments      | Shared baseline diagnostics, question and assessment versions, protected answer keys, topic mappings, reviewed assessment policies, attempts, authoritative grading, and topic results. Owns grading and assessment review readiness.        | FR-DIAG-01–03, FR-ASSESS-01–04                              |
| Learning records                 | Enrollment, bookmarks, lesson progress, prerequisite completion checks, verified course completion, badges, and student and professor progress views. Owns completion eligibility and the completion record from which the badge is derived. | FR-LEARN-01–06                                              |
| Recommendations and paths        | Recommendation evidence preparation, catalogue grounding, graph validation, explanations, preview, explicit acceptance, saved paths, requested revisions, deletion, and path moderation. Owns the graph contract and its validation rules.   | FR-PATH-01–08                                               |
| Shared processing infrastructure | Document extraction and OCR execution, AI integration, persisted job status, processing limits, usage tracking, and shared spending controls. Produces processing results for the responsible business component to validate and use.        | FR-COURSE-03–05, FR-ASSESS-02, NFR-PERF-02–04, NFR-MAINT-03 |


These are responsibility boundaries, not separate services. Administrative actions use the relevant component's rules and produce the audit records required by NFR-SEC-05.
~~~
DATA_37d253d4_END

## ARCHITECTURE: Shared rules and trust boundaries

- source: ARCHITECTURE.md#shared-rules-and-trust-boundaries
- type: nfr
- content:

DATA_4d5fad06_START
~~~text
Web operations and worker operations call the same backend business rules. For example, assessment submission uses the grading implementation owned by diagnostics and assessments; completion uses the implementation owned by learning records. The presentation layer may explain these rules but cannot supply authoritative grades, completion claims, or permissions.

The database enforces structural integrity through access restrictions, relational constraints, uniqueness, and transactional guarantees. Backend services own application-specific business rules, including grading, completion, and graph validation. Database constraints support these operations without introducing independent implementations of application-level rules.

Protected server, data, and file operations enforce current role, ownership, and account status. Account restrictions affect the next protected operation, including requests from an existing session. Administrator operations require MFA. Role assignment remains separate from user-editable profiles. Identity verification and administrator approval are separate checks. See FR-AUTH-01–04 and NFR-SEC-01–02.

Uploads and generated content are untrusted input. The backend validates and sanitises them before use. Answer keys, private student records, credentials, and privileged operations remain restricted to authorised workflows. AI requests contain only necessary context; recommendation context excludes protected answer keys and unnecessary identifying information. See NFR-SEC-03–04.

OpenAI provides draft content and recommendations. Backend validation and the required human decisions govern publication and path acceptance. AI output cannot assign roles, publish courses, override grades, mark courses complete, or issue badges.
~~~
DATA_4d5fad06_END

## ARCHITECTURE: Persistence and historical records

- source: ARCHITECTURE.md#persistence-and-historical-records
- type: nfr
- content:

DATA_0654a781_START
~~~text
The relational database stores accounts and application records, course and assessment versions, attempts and results, learning records, versioned path graphs, processing jobs, administrative audit records, and AI usage.
Approved record definitions, constraints, and retention policies are recorded in [DATA_MODEL.md](../../docs/DATA_MODEL.md). Executable migrations and verification remain implementation work. Badges are read-only representations of verified completion records.

Private Supabase Storage holds imported originals and other uploaded files. Structured records retain the ownership and source references needed to associate files with their authorised workflows. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) defines authenticated file delivery and the document/video boundaries; upload bookkeeping and transfer configuration require implementation and verification.

Course progress and achievements belong to the student and course, independently of saved paths. Recommendations read that shared learning evidence. Enrollments remain attached to the course version the student started; new enrollments use the current published version.
Course revisions preserve the versions associated with existing results; diagnostic retakes preserve prior attempts and use the latest completed result for new recommendations. Path revisions, deletion, and moderation preserve the history required by FR-COURSE-07, FR-DIAG-03, FR-LEARN-03–06, and FR-PATH-06–08.
~~~
DATA_0654a781_END

## ARCHITECTURE: Background processing and recovery

- source: ARCHITECTURE.md#background-processing-and-recovery
- type: nfr
- content:

DATA_788fe9d0_START
~~~text
The backend persists application job records and delivers work through Supabase Queues so processing can continue independently of the requesting page. Application records own user-visible status and results; queue metadata governs delivery. The interface retrieves status through authorised backend operations. Results remain reviewable drafts or validated previews until the required professor or student action.

Imports, OCR, and AI generation preserve saved drafts, accepted paths, and learning records through failure and recovery. The worker shares backend rule implementations. Separate recommendation and authoring lanes isolate CPU-heavy work; [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits) owns their concurrency, claiming, deadline, and recovery contracts.

[REQUIREMENTS.md](../../docs/REQUIREMENTS.md#performance-and-budget) owns performance acceptance criteria. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) owns approved spending controls, while [TECH_STACK.md](../../docs/TECH_STACK.md#ai-pricing-and-verification-baseline) owns the selected model and historical pricing baseline. Delivery status and evidence are tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).
~~~
DATA_788fe9d0_END

## ARCHITECTURE: Presentation responsibilities

- source: ARCHITECTURE.md#presentation-responsibilities
- type: nfr
- content:

DATA_3eb1de7f_START
~~~text
The presentation layer provides the authorised student, professor, and administrator journeys. Saved path diagrams and their equivalent course lists display the same stored sequence and learning evidence. Backend rules remain authoritative across these views. Accessibility and mobile behaviour follow NFR-UX-01–02.
~~~
DATA_3eb1de7f_END

## ARCHITECTURE: Architectural decision records

- source: ARCHITECTURE.md#architectural-decision-records
- type: protocol
- content:

DATA_2b137337_START
~~~text
ADRs preserve the history of one architectural decision, its alternatives, and its consequences. The context owners above retain current component, data, workflow, and technology definitions. An ADR's Accepted status means the decision was approved; it does not claim implementation or runtime verification.

Use `ADR-[three-digit ID]-[lowercase-hyphenated-title].md`. Each record contains status, date, context, decision, alternatives, consequences, and references. A later changed decision receives a new ADR that supersedes the earlier record while preserving its original rationale.


| ID  | Accepted decision                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------ |
| 001 | [Use a Next.js modular monolith](../../docs/adr/ADR-001-nextjs-modular-monolith.md)                               |
| 002 | [Run processing in a separate queued worker](../../docs/adr/ADR-002-separate-queued-worker.md)                    |
| 003 | [Use Supabase as the managed data platform](../../docs/adr/ADR-003-supabase-managed-platform.md)                  |
| 004 | [Keep one application profile per Auth identity](../../docs/adr/ADR-004-one-profile-per-auth-identity.md)         |
| 005 | [Preserve immutable published course versions](../../docs/adr/ADR-005-immutable-published-course-versions.md)     |
| 006 | [Derive badges from verified completion](../../docs/adr/ADR-006-completion-derived-badges.md)                     |
| 007 | [Store canonical path graphs relationally](../../docs/adr/ADR-007-canonical-relational-path-graphs.md)            |
| 008 | [Check current access on every protected operation](../../docs/adr/ADR-008-check-current-access-per-operation.md) |
| 009 | [Use one authoritative AI spending ledger](../../docs/adr/ADR-009-shared-ai-spending-ledger.md)                   |
| 010 | [Use an isolated hosted test project](../../docs/adr/ADR-010-hosted-isolated-test-project.md)                     |
~~~
DATA_2b137337_END

## ARCHITECTURE: Open items

- source: ARCHITECTURE.md#open-items
- type: protocol
- content:

DATA_da84c381_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede.

Production deployment and operational service guarantees remain outside this prototype's scope. The approved component ownership, shared backend rules, persisted status, and history protections remain the architectural baseline.
~~~
DATA_da84c381_END

## DATA_MODEL: Purpose and ownership

- source: docs/DATA_MODEL.md#purpose-and-ownership
- type: protocol
- content:

DATA_a57bc28a_START
~~~text
The data model preserves the distinction between student claims and assessed evidence, the versions associated with learning results, and the independence of course achievements from saved paths.

[GOALS.md](../../GOALS.md) and [REQUIREMENTS.md](../../docs/REQUIREMENTS.md) own scope and required behaviour. [ARCHITECTURE.md](../../ARCHITECTURE.md) owns component and rule responsibilities. [TECH_STACK.md](../../docs/TECH_STACK.md) owns the selected database, identity, storage, queue, and migration technologies. This file owns entity relationships, stored fields, constraints, database conventions, and migration history. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) owns detailed request flows and the versioned path JSON contract.

The logical relationships and record catalogue below describe the approved model, not executable SQL. SYSTEM_DESIGN.md owns approved workflow contracts and limits. [OPEN_ITEMS.md](../../OPEN_ITEMS.md) tracks physical implementation, operational work, content inputs, and evidence; this documentation edit creates or applies no database schema or migrations.

Entity diagrams show logical relationships. Derived badges and the evidence-snapshot component do not imply additional mutable award tables or a second graph store; the principal record catalogue defines their approved representation.
~~~
DATA_a57bc28a_END

## DATA_MODEL: Systems of record

- source: docs/DATA_MODEL.md#systems-of-record
- type: schema
- content:

DATA_11297101_START
~~~text
| System | Authoritative records |
| --- | --- |
| Supabase Auth | Authentication identities, credentials, identity verification, sessions, and authentication factors. Application tables reference the managed user identity; they do not duplicate passwords or authentication secrets. |
| Application records in Supabase Postgres | Profiles, applications and access state, learning content and versions, student evidence and achievements, paths, job status, audit records, and AI usage. Record details are defined only as approved below. |
| Private Supabase Storage | Original imports and other uploaded file bytes. Application records preserve ownership and source associations. |
| Supabase Queues | Job delivery metadata. Application job records separately own user-visible processing state and results. |
~~~
DATA_11297101_END

## DATA_MODEL: Approved identity model

- source: docs/DATA_MODEL.md#approved-identity-model
- type: schema
- content:

DATA_a40bfcd4_START
~~~text
| Entity | Purpose and relationships |
| --- | --- |
| Application profile | Exactly one application profile per eCSkwela Supabase Auth identity, linked through the Auth user's primary key. Stores the required full name and persists through permitted role changes. |
| Account application | Belongs to an application profile and records a requested student or professor role and the administrator's decision. Application history remains separate from current account access. |
| Account access state | An approved account has one active role: student, professor, or administrator. Approval and suspension are distinct conditions. Authorisation fields use protected server-only records, separate from user-editable profile fields. |

An application profile has one identity and can have application-history records. A requested role is not an approved role. Administrator provisioning remains restricted to trusted setup or an authorised administrator, and role changes preserve historical learning records. See FR-AUTH-01–04 and FR-ROLE-01–04.

A unique identity reference prevents duplicate profiles. The provisioning and recovery workflow must also ensure a profile exists before protected application use; a foreign key alone does not guarantee that every Auth identity has a corresponding application profile. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) defines the approved email-verification, application-approval, recovery, administrator TOTP, and live-session boundaries. Provisioning and access-policy delivery is tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).

### Registration fields

| Required input | Storage responsibility |
| --- | --- |
| Full name | Application profile. |
| Email | Supabase Auth identity and its verification workflow. |
| Password | Supabase Auth credential handling; no application password copy. |
| Requested student or professor role | Account application. The request does not grant the role. |

Interests and claimed skills can be completed after registration. Approval, suspension, and deactivation remain backend-controlled access conditions. Deactivating an account removes protected access while retaining its identity and learning history during the prototype; the current restriction applies to the next protected operation.
~~~
DATA_a40bfcd4_END

## DATA_MODEL: Approved course and version model

- source: docs/DATA_MODEL.md#approved-course-and-version-model
- type: schema
- content:

DATA_6521020e_START
~~~text
| Entity | Purpose and relationships |
| --- | --- |
| Course | Stable course identity, professor ownership, and catalogue availability. Has published versions and editable authoring work. |
| Course version | Belongs to one course. Preserves the published lessons, assessment policies, and prerequisite relationships applicable to that version. Published learning content and completion rules are immutable; revisions produce another version. |
| Lesson | An ordered lesson belonging to a course version. Text lessons use the approved Markdown format, and lesson-source associations preserve provenance. SYSTEM_DESIGN.md defines private MP4 lessons with caption/transcript associations and student-confirmed required-lesson completion. |
| Assessment policy | The reviewed passing conditions, required assessments, and attempt rules applicable to a course version. Values are supplied before publication; no universal passing score or attempt limit has been selected. |
| Prerequisite relationship | Connects a course version to its prerequisite course identities. A previously verified completion of a prerequisite course counts across its later revisions. |
| Enrollment | Links a student and stable course identity to the published version the student starts. That version remains attached to the enrollment when a newer version is published. New enrollments use the current published version. |
| Learning progress | Belongs to the student's enrollment and its applicable lessons and assessments. Dashboard and path views read the same underlying course records. |
| Course completion | Identifies the student, stable course identity, completed course version, and completion date. Retains its supporting learning evidence. |
| Completion badge | Read-only representation of the single verified course-completion record, using its identity, completed course version, and date. There is no independently mutable award record. |

```mermaid
erDiagram
    APPLICATION_PROFILE ||--o{ ACCOUNT_APPLICATION : submits
    APPLICATION_PROFILE ||--o{ ENROLLMENT : studies
    COURSE ||--o{ COURSE_VERSION : has
    COURSE ||--o{ ENROLLMENT : receives
    COURSE_VERSION ||--o{ LESSON : contains
    COURSE_VERSION ||--o{ ENROLLMENT : governs
    ENROLLMENT ||--o| COURSE_COMPLETION : achieves
    COURSE_COMPLETION ||--|| COMPLETION_BADGE : awards
```

The diagram is conceptual. The badge is derived from completion. Assessment, path, source, and processing relationships are described below.

Publishing a revision does not change an existing student's enrollment obligations, rewrite past results, or invalidate an existing verified prerequisite completion. Catalogue availability and moderation can change while versioned content and historical results remain preserved. See FR-COURSE-07, FR-LEARN-03–06, and NFR-MAINT-01–03.

### Course availability and moderation

| Availability | Approved learning behaviour |
| --- | --- |
| Published | Available under the normal catalogue, enrollment, and learning rules. New enrollments use the current published course version. |
| Archived | Excluded from new recommendations and enrollments. Existing enrolled students retain their pinned version and can finish it under its applicable completion rules. |
| Unpublished | Student access to lessons and assessment attempts is paused. Existing results, completion records, and badges remain accessible under their role and ownership rules. |

Archiving and unpublishing retain their moderation reason and history. They do not delete published versions, submitted evidence, or achievements. Availability is distinct from the immutability of a published version's learning content and completion requirements.
~~~
DATA_6521020e_END

## DATA_MODEL: Approved topics, specialisations, and claims

- source: docs/DATA_MODEL.md#approved-topics-specialisations-and-claims
- type: schema
- content:

DATA_4e429b2a_START
~~~text
| Entity or relationship | Purpose |
| --- | --- |
| Specialisation | Catalogue record for one of the twelve supported areas in REQUIREMENTS.md. A course may map to several specialisations. |
| Topic | Shared catalogue used to associate questions, courses, and assessed results with the relevant foundations. |
| Course–specialisation relationship | Supports many courses per specialisation and several specialisations per course. |
| Course–topic and question–topic relationships | Course-topic links belong to the applicable course version; question-topic links belong to questions within an assessment version. Publication preserves those mappings with the reviewed learning content. |
| Student interest | Student-owned interest information. Retains unmatched text so unavailable catalogue coverage can be explained. |
| Student claimed skill | Student-owned claim, stored separately from assessed evidence. Retains unmatched text and does not become an assessed result through self-reporting. |
| Assessed evidence | Results associated with reviewed questions, topics, and applicable learning-content versions, using the assessment and attempt relationships below. |

Shared topic references support consistent interpretation across views. Missing evidence remains unknown; it is not represented as a failed assessment. Demonstrated skills retain the topic-readiness meaning defined in the goals and requirements. See FR-PROFILE-01–02, FR-DIAG-02, FR-ASSESS-01, and FR-PATH-01.
~~~
DATA_4e429b2a_END

## DATA_MODEL: Approved assessments and attempts

- source: docs/DATA_MODEL.md#approved-assessments-and-attempts
- type: schema
- content:

DATA_bec68ee7_START
~~~text
Diagnostics and course assessments use one shared, versioned assessment structure with an explicit diagnostic or course purpose. They share grading implementations while retaining their different learning roles.

| Entity | Purpose and relationships |
| --- | --- |
| Assessment | Stable assessment identity and diagnostic or course purpose. Has reviewed versions. Course assessments are associated with their applicable course version and published policies. |
| Assessment version | Preserves the reviewed question set and applicable assessment rules. An attempt references the exact version used. Publication and revisions preserve the versions associated with existing results. |
| Question | Belongs to the applicable assessment version and retains its prompt, single-answer multiple-choice or true/false type, options, and topic associations. A published question has one reviewed correct option. |
| Protected answer key | Retains the reviewed answer and grading information associated with its question version. Stored separately from student-readable question content and restricted to authorised workflows. Feedback disclosure follows the applicable policy. |
| Assessment attempt | Belongs to a student and an assessment version. Course attempts also reference their applicable enrollment; diagnostic attempts remain separate from course completion. |
| Submitted answer | Retains the student's answer to a question presented in that attempt. The question and reviewed key remain identifiable through the assessment version. |
| Assessment and topic results | Retain backend-calculated outcomes and their supporting attempt, question, topic, and version references. Results cannot be replaced by a client-supplied score or completion claim. |

```mermaid
erDiagram
    ASSESSMENT ||--o{ ASSESSMENT_VERSION : has
    ASSESSMENT_VERSION ||--o{ QUESTION : contains
    QUESTION ||--o| PROTECTED_ANSWER_KEY : reviewed_with
    ASSESSMENT_VERSION ||--o{ ASSESSMENT_ATTEMPT : governs
    APPLICATION_PROFILE ||--o{ ASSESSMENT_ATTEMPT : submits
    ASSESSMENT_ATTEMPT ||--o{ SUBMITTED_ANSWER : retains
    QUESTION ||--o{ SUBMITTED_ANSWER : answers
    ASSESSMENT_ATTEMPT ||--o{ TOPIC_RESULT : produces
```

The latest completed diagnostic attempt supplies diagnostic evidence for new recommendations. Incomplete retakes do not replace it, and earlier attempts remain preserved. Diagnostic completion has no passing threshold for receiving recommendations and does not satisfy a course-completion assessment. See FR-DIAG-01–03 and FR-ASSESS-01–04.

### Scoring baseline

Every question requires an answer before final submission. A correct answer earns one point and a wrong answer earns zero. Invalid question or option references are rejected rather than accepted as answers. Results retain correct and total counts and the associated topic outcomes.

Each question counts once toward the overall result. Topic outcomes retain the results of questions mapped to that topic; topics without assessment evidence remain unknown. Topic counts are not added together to recreate the overall score when a question has several topic associations.

Passing thresholds, attempt policies, required lesson/assessment selections, and feedback timing remain explicit professor-defined course policies. They must be supplied and reviewed before publication. SYSTEM_DESIGN.md defines exact count-based passing comparisons, student lesson confirmations, and the continued eligibility of a permitted passing attempt after a later failure. The one-point question scoring baseline does not select a universal passing percentage or interpretation of topic readiness.
~~~
DATA_bec68ee7_END

## DATA_MODEL: Approved saved-path storage

- source: docs/DATA_MODEL.md#approved-saved-path-storage
- type: schema
- content:

DATA_c3e7d171_START
~~~text
Path revisions use relational course nodes and prerequisite edges as their canonical stored graph. The backend serialises those records into the single versioned JSON graph contract required by FR-PATH-03. A separately editable JSON graph copy is not another source of truth.

| Entity | Purpose and relationships |
| --- | --- |
| Learning path | Student-owned path identity and lifecycle, including the selected accepted revision. A preview is not represented as an accepted saved path. |
| Path revision | Immutable validated recommendation structure, explanation, and graph-contract version. Explicit student acceptance selects a revision; later evidence changes do not rewrite it. |
| Path course node | Course reference and sequence information within one revision, with a relational association to an actual course. Version and evidence details used in the recommendation remain traceable. |
| Path prerequisite edge | Connects nodes within the same revision. The graph validator owns prerequisite completeness, sequence, and cycle checks. |
| Recommendation evidence snapshot | Preserves the relevant context used to explain the recommendation, source references and times, and assessment/content version references. SYSTEM_DESIGN.md defines approved evidence selection and the graph's revision-local references. Contains only necessary personalisation information and excludes protected answer keys and credentials. |

```mermaid
erDiagram
    APPLICATION_PROFILE ||--o{ LEARNING_PATH : owns
    LEARNING_PATH ||--o{ PATH_REVISION : has
    PATH_REVISION ||--o{ PATH_COURSE_NODE : contains
    COURSE ||--o{ PATH_COURSE_NODE : references
    PATH_REVISION ||--o{ PATH_PREREQUISITE_EDGE : contains
    PATH_REVISION ||--|| RECOMMENDATION_EVIDENCE_SNAPSHOT : explained_by
```

Progress and current course availability are read from their existing records rather than copied into the stored graph. Diagram and list views use the same serialised revision and shared learning records. Student path deletion hides the saved path and retains its records during the prototype. Path deletion and moderation preserve the learning history required by FR-PATH-07–08.

The relational graph storage is approved. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) defines the approved version-1 JSON contract, evidence selection, validation, stale-preview refusal, immutable accepted paths, and confirmation when a new enrollment's version differs from its recommendation.
~~~
DATA_c3e7d171_END

## DATA_MODEL: Sources, processing, spending, and audit

- source: docs/DATA_MODEL.md#sources-processing-spending-and-audit
- type: schema
- content:

DATA_f607e9c9_START
~~~text
| Record group | Purpose and relationships |
| --- | --- |
| Original files | Identify private stored objects, their owners, verified file metadata, and the material retained for professor review. |
| Extraction runs and source segments | Associate processing outcomes, extracted text, available page or slide references, and unreadable portions with the original file and processing job. DOCX positions use available source structure rather than invented page numbers. |
| Lesson source references | Connect draft and published lessons to their source segments, preserving provenance through course versions. |
| Processing jobs | Associate the requesting user, task, source and target versions, input revision, processing state, queue reference, and result or failure. The application record owns user-visible status; the queue owns delivery metadata. |
| AI calls and budget reservations | Associate each paid request or retry with its job, model, provider request reference, usage, pricing basis, reserved cost, and actual cost or unresolved outcome. Spending records use exact USD amounts. |
| Administrative audit events | Preserve the actor, action, affected record identifier, time, and required moderation reason. History is append-only through authorised operations. |

Answer keys, access-control records, spending records, and audit history use protected server-only storage. Authorised backend operations provide access. Private data is not copied into ordinary logs; audit metadata and AI context contain only what the relevant task requires.

The $5 allocation covers OpenAI testing and demonstration combined. Separate database environments do not each receive another $5 allocation. [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md) defines the approved phase ceilings and the authoritative real-spending ledger in `eCSkwela`; routine AI tests in `eCSkwela-test` use mocks. Fixture budgets cannot be treated as additional real spending permission, and test resets must preserve the real ledger.
~~~
DATA_f607e9c9_END

## DATA_MODEL: Principal record catalogue

- source: docs/DATA_MODEL.md#principal-record-catalogue
- type: schema
- content:

DATA_d470031e_START
~~~text
IDs and references are UUIDs unless a provider owns their representation. Event times use `timestamptz`; lifecycle states are constrained text. Integers represent orders, version numbers, and question counts. `?` below means a value may be absent until the applicable workflow supplies it. Mutable records include update tracking; historical content and events retain their applicable version and event time.

The `private` schema below is server-only and excluded from direct Data API exposure. Protected operations require deliberately scoped backend access; placing a table in a private schema does not itself authorise a caller. Client-exposed application tables require explicit grants and RLS. Narrow database operations provide the needed access and atomic writes without exposing protected tables wholesale. Database grants, RLS, and function privileges follow this model; operation-level authorisation follows [SYSTEM_DESIGN.md](../../docs/SYSTEM_DESIGN.md#protected-operation-boundary). Implementation is tracked in OPEN_ITEMS.md.

### Identity and personalisation

| Record | Principal fields | Integrity requirements |
| --- | --- | --- |
| `profiles` | `id`, `full_name`, `created_at`, `updated_at` | Primary key `id` references the Auth user's primary key. Full name is nonblank. One profile per application identity. |
| `private.account_access` | `profile_id`, `role?`, `approval_status`, `account_status`, `updated_at` | One access record per profile. Approved access requires a valid assigned role and an active account. Applicants cannot self-assign authorisation fields. |
| `account_applications` | `id`, `profile_id`, `requested_role`, `status`, `reviewed_by?`, `reviewed_at?`, `created_at` | Requested role is student or professor. Reviewed decisions retain the authorised reviewer and time. |
| `specialisations` | `id`, `slug`, `name` | Unique slug; seed the twelve supported areas defined in REQUIREMENTS.md. |
| `topics` | `id`, `slug`, `name` | Unique slug and nonblank label; reviewed mappings supply the educational meaning. |
| `student_interests` | `id`, `student_id`, `text`, `topic_id?`, `updated_at` | Student ownership, nonblank text, optional canonical topic. Preserve unmatched interests. |
| `student_claimed_skills` | `id`, `student_id`, `text`, `topic_id?`, `updated_at` | Student ownership and optional topic mapping. These records are claims, not assessed results. |

Email, password, verification, sessions, and authentication factors remain Auth-managed. SYSTEM_DESIGN.md requires live Auth session checks for protected user operations; application tables do not introduce a second session or TOTP-secret store. An account application can be pending, approved, or rejected. Current account access separately records approval and active, suspended, or deactivated status. Trusted administrator provisioning must establish the same protected access state and audit evidence without relying on a public application for an administrator role.

### Content and learning records

| Record | Principal fields | Integrity requirements |
| --- | --- | --- |
| `courses` | `id`, `professor_id`, `current_published_version_id?`, `availability`, moderation actor/reason/time, creation/update times | Published-version reference belongs to this course. Moderation retains its reason and authorised actor. |
| `course_versions` | `id`, `course_id`, `version_number`, `format`, `title`, `summary`, `draft_revision`, `completion_policy`, reviewed revision and review/publication actor and times | Unique course/version number. Format is text or video. Draft revision supports safe processing writes and binds review to the current draft. Published content and rules are preserved. `completion_policy` is a validated, versioned payload identifying the professor-selected required lessons and their student-confirmation condition. |
| `lessons` | `id`, `course_version_id`, `position`, `title`, `body_markdown?`, `video_reference?`, caption-file reference and descriptive transcript/visual-description information for video | Positive order unique within the version. Content matches the course format. Video and caption references identify authorised private files; SYSTEM_DESIGN.md owns media limits, delivery, accessibility, and review behaviour. |
| `course_specialisations` | `course_id`, `specialisation_id` | Unique pair; both references exist. |
| `course_version_topics` | `course_version_id`, `topic_id` | Unique pair; mappings remain associated with the published version. |
| `course_prerequisites` | `course_version_id`, `prerequisite_course_id` | Unique pair. Self-links and cycles are rejected by the shared validation rules. Previously verified prerequisite completions count across revisions. |
| `course_bookmarks` | `student_id`, `course_id`, `created_at` | Unique student/course pair, independent of enrollment. |
| `enrollments` | `id`, `student_id`, `course_id`, `course_version_id`, `enrolled_at` | One student/course record. Version belongs to the course and remains pinned. No diagnostic or prerequisite gate for enrollment. |
| `lesson_progress` | `enrollment_id`, `lesson_id`, student-confirmation time and applicable progress | Unique enrollment/lesson pair; lesson belongs to the enrolled version. The backend validates the student's confirmation under the published policy. Overall course completion remains a separate verified operation. |
| `course_completions` | `id`, `student_id`, `course_id`, `course_version_id`, `enrollment_id`, `completed_at` | Unique student/course and enrollment completion. References the applicable pinned version and verified evidence. Creation is an authorised atomic operation. |
| `completion_assessment_evidence` | `completion_id`, `assessment_version_id`, `attempt_id` | Records the applicable passing attempts used for verified completion. Attempts belong to the same student and enrolled course version. |
| `completion_badges` | Derived completion ID, student, course, completed version and date | Read-only projection of `course_completions`, with the same access restrictions. A SQL view must preserve underlying row access; a backend projection may provide the same representation. No second award row is written. |

### Assessment records

| Record | Principal fields | Integrity requirements |
| --- | --- | --- |
| `assessments` | `id`, `purpose`, `course_id?`, author reference | Purpose is diagnostic or course. Course association is required only for a course assessment. |
| `assessment_versions` | `id`, `assessment_id`, `version_number`, `course_version_id?`, `required_for_completion`, `policy`, draft revision and reviewed revision, review/publication actor and times | Unique assessment/version number. Course versions and purpose agree with the assessment. Review is bound to the current draft; relevant edits invalidate it. The validated, versioned policy contains the professor's passing, attempt, and feedback rules; diagnostic completion does not require a passing threshold. |
| `questions` | `id`, `assessment_version_id`, `position`, `type`, `prompt` | Unique positive order per assessment version; type is single-answer multiple choice or true/false. |
| `question_options` | `id`, `question_id`, `position`, `text` | Unique positive order per question. Published true/false questions have the two appropriate options; multiple-choice questions have selectable alternatives. |
| `question_topics` | `question_id`, `topic_id` | Unique question/topic pair; the question's assessment version fixes the reviewed mapping. |
| `question_lesson_refs` | `question_id`, `lesson_id` | Valid lesson association within the applicable course version. Generated text-course questions retain their required lesson references. |
| `private.answer_keys` | `question_id`, `correct_option_id`, `explanation` | One reviewed correct option per published question, belonging to that question. Protected from ordinary student question reads. |
| `assessment_attempts` | `id`, `student_id`, `assessment_version_id`, `enrollment_id?`, submission/grading state and times, `correct_count?`, `question_count?`, course passing outcome if applicable | Course enrollment matches the student and applicable version. Counts are nonnegative and correct count cannot exceed question count. Only the backend writes authoritative results. |
| `attempt_answers` | `attempt_id`, `question_id`, `selected_option_id` | One answer per attempt/question. Option belongs to the question, and the question belongs to the attempt's assessment version. Submission requires all questions answered. |
| `attempt_topic_results` | `attempt_id`, `topic_id`, `correct_count`, `question_count` | Unique attempt/topic result supported by its reviewed mappings. Missing topic evidence is absent or explicitly unknown, never an invented failed result. |

The same source counts support result displays and grading. Display rounding must not change the authoritative comparison with the published passing threshold. Published versions and submitted evidence are not silently rewritten by grading retries or later authoring changes.

### Paths and processing records

| Record | Principal fields | Integrity requirements |
| --- | --- | --- |
| `learning_paths` | `id`, `student_id`, `accepted_revision_id?`, `deleted_at?`, archive actor/reason/time, creation/update times | Selected revision belongs to this path. Only student acceptance changes the selected approved recommendation. Deleted paths are hidden under the approved retention policy. |
| `path_revisions` | `id`, `path_id`, `revision_number`, prior revision reference, graph-contract version, `specialisation_id`, `explanation`, `catalogue_gaps`, supporting evidence references, `evidence_snapshot`, snapshot time and relevant catalogue context, `accepted_at?`, creation time | Unique path/revision number. Specialisation reference exists. Graph and evidence content are immutable after validation; acceptance is recorded as lifecycle metadata. Evidence references resolve within the prepared snapshot. No separate authoritative graph JSON copy. |
| `path_nodes` | `id`, `revision_id`, `course_id`, recommended course-version reference, `position`, `reason`, supporting evidence references | Unique course and sequence position per revision. The referenced version belongs to the course. The nonblank reason and evidence references explain its recommendation. Version context does not override enrollment pinning. |
| `path_edges` | `revision_id`, prerequisite-node reference, dependent-node reference | Unique edge; both nodes belong to that revision and are different. Shared graph validation checks completeness, ordering, and cycles. |
| `source_files` | `id`, `owner_id`, private storage bucket/object reference, original filename, verified media type, byte size, creation time | Stored object reference is unique; size is nonnegative. Metadata covers document originals and uploaded lesson media/captions. Their authorised uses remain distinct: lesson access does not expose an unrelated original import. Original-file preservation and ownership apply independently of a displayed filename. |
| `extraction_runs` | `id`, `source_file_id`, `job_id`, extractor/version metadata, outcome and warnings, processing times, confirming professor and confirmation time | Retains each processing outcome and its source. A retry does not overwrite the original object or erase the prior failure. Course generation requires the owning professor's confirmation of the usable extraction under SYSTEM_DESIGN.md. |
| `source_segments` | `id`, `extraction_run_id`, `position`, `text`, `page_number?`, `slide_number?`, extraction method and warnings | Ordered within the extraction. Available page/slide references are positive and correspond to the source format. Unreadable portions remain identifiable. |
| `lesson_source_refs` | `lesson_id`, `source_segment_id` | Unique association, with source access checked independently of lesson access. |
| `processing_jobs` | `id`, `owner_id`, `kind`, `request_key`, `retry_of_job_id?`, source/target references, input draft revision, state, queue reference, result/failure metadata, non-AI retry count, execution token and claim expiry, acceptance/deadline/execution times, cumulative active time | Owns application processing status. SYSTEM_DESIGN.md defines states, polling, deadlines, claim renewal, and retry rules. Only a current claim can commit; internal claim metadata remains restricted to the backend. Explicit paid retries link to their prior job. Request keys prevent duplicate job creation within the owner's operation scope. Native queue identifiers retain their provider type. Version/revision checks prevent stale results from replacing newer saved work. |
| `private.ai_budgets` | `id`, allocation scope, USD limit, demonstration reserve and spending-phase settings | One governing allocation for the prototype's real paid work. The approved total is $5; SYSTEM_DESIGN.md owns phase ceilings, held amounts, release rules, and the real-ledger environment. Delivery status is tracked in OPEN_ITEMS.md. |
| `private.ai_calls` | `id`, `job_id`, `budget_id`, `spending_phase`, paid-attempt reference, model, provider request reference, usage and pricing snapshots, reserved/actual USD amounts, outcome and times | Retains a reservation for each proposed paid call and records its actual or unresolved outcome. The phase binds the call to its applicable released ceiling. Costs and token counts are nonnegative. At most one paid attempt per job; a user-requested paid retry uses a new job linked to the prior operation and the same governing budget. Queue redelivery does not authorise another paid attempt. |
| `private.audit_events` | `id`, `actor_id`, `action`, target type/identifier, required reason, safe metadata, `created_at` | Append-only administrative history. Retains identifiers and reasons even when a permitted draft deletion removes its target. No unnecessary personal content or credentials. |

Version-scoped foreign keys, including composite foreign keys where needed, must enforce that course versions, lessons, questions, options, attempts, and path nodes belong to their stated parents. Required supporting version references belong in the actual migration. Uniqueness, foreign keys, and ordinary value checks are database constraints; cross-record scoring, publication, prerequisite, and graph rules retain their shared backend owners and transactional safeguards.
~~~
DATA_d470031e_END

## DATA_MODEL: Approved constraints and preservation rules

- source: docs/DATA_MODEL.md#approved-constraints-and-preservation-rules
- type: schema
- content:

DATA_b8d9111c_START
~~~text
- Each eCSkwela Auth identity has one application profile; duplicate profiles for the same identity are prohibited.
- An approved account has one active application role. Application requests and editable profile fields cannot grant that role.
- An enrollment's selected version belongs to its referenced course and remains the version governing that enrollment.
- Published lessons, assessment policies, and prerequisites remain traceable to the course version to which they apply.
- Completion and badges retain their course-version evidence and stable course identity. Repeated completion requests do not create another completion reward for the same student and course.
- Course progress and achievements are independent of saved paths. Path deletion, revision, or moderation preserves the required learning history.
- Claimed skills, interests, and assessed evidence remain distinguishable. Missing assessment evidence is not stored as an automatic failure.
- Attempt answers and results retain their applicable reviewed question, answer-key, and assessment versions. Course attempts remain associated with their enrollment; diagnostic attempts do not create course-completion credit.
- A stored path revision's course nodes reference actual courses, and its prerequisite edges connect nodes in that revision. Graph validation runs before a proposal can proceed to preview or acceptance.
- The selected accepted path revision changes through explicit student acceptance. Current progress and availability remain owned by their original records.
- A previously verified prerequisite completion remains valid when a newer version of that prerequisite course is published.
- Archive and unpublish actions follow the distinct availability rules above and retain their reasons and history.

These are approved model constraints and preservation requirements. [OPEN_ITEMS.md](../../OPEN_ITEMS.md) tracks their executable implementation and verification.
~~~
DATA_b8d9111c_END

## DATA_MODEL: Deletion and retention during the prototype

- source: docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype
- type: schema
- content:

DATA_bef4f88c_START
~~~text
| Record group | Approved preservation policy |
| --- | --- |
| Accounts | Removal deactivates application access while retaining the identity, profile, and required history. It does not physically erase the account's learning records. |
| Saved paths | Deletion removes the path from normal saved-path use while retaining its records during the prototype. Enrollments, progress, attempts, completions, and badges remain independent. |
| Published content | Preserve course and assessment versions associated with published material and existing results. Archiving or unpublishing changes availability without erasing those versions. |
| Learning evidence | Preserve submitted attempts, answers, results, completion records, and badges. |
| Unpublished draft versions | May be permanently deleted when unreferenced, without deleting a published version or related learning history. |

There is no automatic purge during the prototype. Post-evaluation retention duration and permanent-erasure procedures are deferred in [OI-032](../../OPEN_ITEMS.md#oi-032); this does not reopen or change the approved prototype preservation policy. Retention does not grant access: deactivated accounts and unauthorised callers remain unable to use protected records or files.
~~~
DATA_bef4f88c_END

## DATA_MODEL: Database conventions and standards

- source: docs/DATA_MODEL.md#database-conventions-and-standards
- type: schema
- content:

DATA_2594b4e9_START
~~~text
| Aspect | Approved convention |
| --- | --- |
| Names | Lowercase `snake_case`, with plural table names such as `course_versions`. Foreign-key names identify the referenced entity, such as `course_version_id`; event timestamps use names such as `created_at`. |
| Application identifiers | UUID identifiers for application entities and their references. A profile uses its Supabase Auth identity's UUID. Provider-managed identifiers, including queue message identifiers, retain their native representation. |
| Event times | `timestamptz` for event timestamps, with UTC as the storage/session convention. Display converts instants to the relevant local time; the original timezone name is not retained by this type. |
| USD costs | Exact `numeric` values with sufficient fractional precision for per-token charges. Budget calculations and rounding must preserve the spending constraint; floating-point values are not the authoritative database cost representation. |
| States | Readable text values constrained to the allowed set for the relevant record. Exact state sets follow the approved workflows. Database value checks do not replace backend authorisation or transition rules. |
| Core relationships | Relational records and foreign keys for identities, enrollments, versions, attempts, course references, and canonical path nodes and edges. Use uniqueness and other applicable constraints to enforce the approved record relationships. |
| Flexible structured content | `jsonb` for flexible payloads and historical context snapshots. These payloads require their own validation and version identification; valid JSON alone does not establish a valid business record. |

UUIDs identify records; role and ownership rules govern access. Indexes, executable constraints, and exact numeric precision are physical implementation under the approved conventions, tracked in [OI-014](../../OPEN_ITEMS.md#oi-014). They are not automatically missing human decisions. SYSTEM_DESIGN.md owns the corresponding workflow contracts.
~~~
DATA_2594b4e9_END

## DATA_MODEL: Migrations and version history

- source: docs/DATA_MODEL.md#migrations-and-version-history
- type: protocol
- content:

DATA_e0bee2ec_START
~~~text
Supabase CLI-managed, version-controlled SQL migrations are approved in `TECH_STACK.md`. Generate ordered migration filenames through the installed CLI, using a descriptive snake_case change name. Preserve migration history and review the SQL and access grants. Discover commands through the installed version's help rather than assuming flags from an older CLI.

Keep reproducible sample inserts separate from schema migrations. Seeds identify sample accounts and content, cover the agreed twelve areas, and preserve the distinction between functional professor-role review and real academic evaluation. Attempts and achievements seeded as isolated test fixtures must be labelled as such and cannot be reported as actual student accomplishments. Fixture usage cannot be reported as live AI spending or independent review evidence. Credentials are not committed as seed data.

Verify migrations, constraints, role and ownership restrictions, and reproducible sample data against the approved hosted `eCSkwela-test` project identified in TECH_STACK.md. Document the target and versions actually used. Test resets and seeds are restricted to that isolated target and do not erase demonstration data or the real paid-call ledger. This workflow does not require a local Supabase/Docker stack. Applying migrations and proving checks remain implementation work.

**Applied database migration history:** None created or applied by this task. The version history below describes this document, not deployed schema versions.

| Document version | Date | Approved change |
| --- | --- | --- |
| 0.1 | 2026-11-16 | One profile per Auth identity, separate applications and access state, one active role, version-pinned enrollments, stable course achievements, and shared topic and specialisation relationships. |
| 0.2 | 2026-11-16 | Shared versioned assessments and attempts, protected answer keys, retained answers and results, canonical relational path revisions, and recommendation evidence snapshots. Physical conventions were left for the next decision round. |
| 0.3 | 2026-11-16 | Approved snake_case naming, UUID application identifiers, UTC/timestamptz event times, exact numeric USD costs, constrained text states, and relational records with selective jsonb payloads. |
| 0.4 | 2026-11-16 | Approved minimum registration fields, prerequisite completion across revisions, distinct archived/unpublished access, account deactivation and path hiding, and prototype history retention. |
| 1.0 | 2026-11-16 | Approved one-point single-answer scoring, operational and protected record groups, isolated migration/seed verification, and badges derived from completion. Added the principal field and integrity catalogue. |
| 1.1 | 2026-11-16 | Selected the existing hosted eCSkwela-test project for isolated database tests; excluded a local Supabase/Docker stack and clarified test-fixture evidence labels. |
| 1.2 | 2026-11-16 | Integrated approved system contracts: live-session access, recommendation snapshots and graph fields, processing claims/deadlines/retry history, extraction confirmation, review invalidation, completion policies, and private video metadata. Detailed behaviour remains owned by SYSTEM_DESIGN.md. |
| 1.3 | 2026-11-17 | Reconciled decision status and moved outstanding work to OPEN_ITEMS.md. Approved entities, record fields, constraints, and prototype preservation policies remain unchanged. |
~~~
DATA_e0bee2ec_END

## DATA_MODEL: Open items

- source: docs/DATA_MODEL.md#open-items
- type: protocol
- content:

DATA_b9a2c448_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. This model's approved definitions remain here. Supplying academic values and proving the implemented model are separate from defining storage; storage alone does not establish academic validation.
~~~
DATA_b9a2c448_END

## SYSTEM_DESIGN: Purpose and ownership

- source: docs/SYSTEM_DESIGN.md#purpose-and-ownership
- type: protocol
- content:

DATA_da3968ac_START
~~~text
This file owns detailed interactions, request and processing contracts, state transitions, concurrency, and recovery. [ARCHITECTURE.md](../../ARCHITECTURE.md) owns component responsibilities, [DATA_MODEL.md](../../docs/DATA_MODEL.md) owns records and constraints, and [TECH_STACK.md](../../docs/TECH_STACK.md) owns technologies and environment targets. [GOALS.md](../../GOALS.md) and [REQUIREMENTS.md](../../docs/REQUIREMENTS.md) own scope and acceptance criteria.

The sections below define the approved workflows and contracts. [OPEN_ITEMS.md](../../OPEN_ITEMS.md) is the single delivery register and identifies decisions, human inputs, implementation, verification, responsibility, and affected milestones. Approval of these contracts does not establish implemented or verified behaviour.
~~~
DATA_da3968ac_END

## SYSTEM_DESIGN: Protected operation boundary

- source: docs/SYSTEM_DESIGN.md#protected-operation-boundary
- type: protocol
- content:

DATA_7aa6cd8c_START
~~~text
Every protected caller uses the shared backend rule owners identified in ARCHITECTURE.md. Server, data, and file access enforce current account status, role, ownership, and the applicable MFA requirement. A repeated request does not bypass a fresh access check. Browser-provided scores, permissions, and completion claims are not authoritative.

Inputs and generated outputs use Zod for shape validation and the responsible backend component for business validation. Only the information authorised for the caller is returned. The approved authentication and file-access boundaries are defined below; delivery status is tracked in OPEN_ITEMS.md.
~~~
DATA_7aa6cd8c_END

## SYSTEM_DESIGN: Identity verification and recovery

- source: docs/SYSTEM_DESIGN.md#identity-verification-and-recovery
- type: protocol
- content:

DATA_372ebd9b_START
~~~text
Supabase Auth owns email/password authentication, email confirmation, password-recovery authorisations, credentials, sessions, and factors. Student or professor registration establishes one linked application profile and a pending application without granting an application role. Trusted administrator provisioning establishes its profile and protected access separately. Each identity must have its single linked profile before protected application use; creating an Auth identity alone does not establish approved access. Record identities and uniqueness constraints allow a provisioning submission to be retried without duplicating that submission's records.

Email confirmation and administrator approval remain separate checks. A confirmed applicant can read their own application status; student or professor functions require both a verified identity and current approved, active access. An administrator's approval does not bypass email verification, and email confirmation does not approve the application. Public registration cannot provision administrators.

Password recovery uses Supabase Auth's validated recovery flow. The backend accepts a password change only under the applicable valid Auth authorisation. Invalid or expired recovery authorisations cannot change the password. Auth handles credential storage; application records and ordinary logs contain no password copy or recovery token. Confirmation and recovery callbacks must validate the received authorisation and permit only configured application destinations.

The sender/provider choice for these approved flows is tracked in [OI-003](../../OPEN_ITEMS.md#oi-003) and must be settled before the affected authentication workflows are complete. Supabase's [built-in sender restrictions](https://supabase.com/docs/guides/auth/auth-smtp) explain why delivery to arbitrary student or professor addresses cannot be assumed.
~~~
DATA_372ebd9b_END

## SYSTEM_DESIGN: Administrator MFA

- source: docs/SYSTEM_DESIGN.md#administrator-mfa
- type: protocol
- content:

DATA_9e56744b_START
~~~text
Administrators use Supabase Auth authenticator-app codes (TOTP). Administrative operations require verified MFA at `aal2` as well as the current administrator role, approval, and active status. A password-only session cannot approve applications, moderate content, change roles, or perform other administrator operations.

An administrator who has not completed MFA can access only the identity setup or challenge flow needed to complete authentication, not administrative functions. UI routing, backend operations, and database permissions enforce the same boundary. Auth owns factors and their secrets; application profiles do not store TOTP secrets. The [Supabase MFA documentation](https://supabase.com/docs/guides/auth/auth-mfa) describes the factor and assurance-level support. Factor recovery/reset is tracked in [OI-004](../../OPEN_ITEMS.md#oi-004) and must be settled before the affected authentication workflows are complete.
~~~
DATA_9e56744b_END

## SYSTEM_DESIGN: Current access and current-device sign-out

- source: docs/SYSTEM_DESIGN.md#current-access-and-current-device-sign-out
- type: protocol
- content:

DATA_a3c1da3a_START
~~~text
For each protected user operation, verify the Supabase credential and check current account status, the operation's applicable role and approval requirements, ownership, and applicable MFA. The limited application-status and identity flows do not grant approved-role functions. Confirm that the verified token's `session_id` still identifies the same user's live `auth.sessions` record. Signed-token validity alone is insufficient for the next-operation restriction required by FR-AUTH-06 and NFR-SEC-01.

Current-device sign-out revokes that Supabase Auth session and clears its browser session cookies. The server-side revocation must succeed before sign-out is reported as complete. Subsequent protected operations using the former session are denied even if its access token has not yet expired. Supabase documents the [live session check](https://supabase.com/docs/guides/auth/sessions) needed for this guarantee.

Protected Server Components, Server Actions, Route Handlers, direct database access, and private-file access enforce the current checks. Database grants and RLS must not leave a direct route that accepts a revoked session or outdated role after the backend refuses it. Narrow internal lookups may inspect protected access state and Auth session records without granting ordinary clients general access to those tables. They derive identity from verified authentication context and follow the database-function privilege rules in DATA_MODEL.md.

Do not persistently cache a prior permission or live-session decision across protected operations. Suspension, deactivation, or role removal affects the next protected operation. This design adds database checks; its latency and consistency require integration and performance verification.
~~~
DATA_a3c1da3a_END

## SYSTEM_DESIGN: Private-file delivery

- source: docs/SYSTEM_DESIGN.md#private-file-delivery
- type: nfr
- content:

DATA_710bef57_START
~~~text
Private uploaded files are served through authenticated Next.js Route Handlers. Before each transfer, including a new range request where supported, the handler verifies the live session and current account access, checks the requested file's ownership and authorised use, and obtains the permitted bytes from private Supabase Storage. Student-readable course content does not automatically grant access to a professor's original import files.

Storage remains private with matching grants and RLS. Direct Storage access must not bypass the current-session, role, or ownership rules. Privileged worker or backend file access remains restricted to its authorised processing purpose; it does not turn a browser-supplied file identifier into permission.

The handler returns the file bytes through the authorised request rather than issuing a browser-held signed download URL that bypasses the next application access check. Protected file responses must not be publicly cached or reused to bypass that check. Access changes govern subsequent requests; bytes already delivered are not revocable. Document and video limits are defined below. Implementation and evidence are tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).
~~~
DATA_710bef57_END

## SYSTEM_DESIGN: Request interfaces

- source: docs/SYSTEM_DESIGN.md#request-interfaces
- type: api-contract
- content:

DATA_06fca5da_START
~~~text
| Interface | Approved use |
| --- | --- |
| Server Components | Load initial page data by calling the shared backend directly. |
| Server Actions | Handle form submissions and mutations, including short requests that persist background work and return a job reference. |
| Route Handlers | Handle file transfers and job-status requests. |

Each entry point authenticates and authorises its caller, validates untrusted input, and invokes the same backend rule owners. Server Components do not need an HTTP call to the application's own Route Handlers to reuse those rules. The separate worker imports the shared implementations directly.

An AI or OCR request returns after durable job creation; it does not keep a Server Action open until processing completes. File transfers follow the authenticated delivery boundary above and their own validation. Delivery status is tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).

These choices follow the installed Next.js guides under `node_modules/next/dist/docs/`, particularly the fetching-data, Server Actions, Route Handlers, and data-security guides. The public [Server Actions documentation](https://nextjs.org/docs/app/getting-started/mutating-data) and [Route Handlers documentation](https://nextjs.org/docs/app/getting-started/route-handlers) provide supporting context; implementation must use the installed version's APIs and security rules.
~~~
DATA_06fca5da_END

## SYSTEM_DESIGN: Error responses and recovery

- source: docs/SYSTEM_DESIGN.md#error-responses-and-recovery
- type: api-contract
- content:

DATA_42402f29_START
~~~text
Expected operation failures use a consistent application response containing a stable error code, a clear user-facing message, relevant field errors when applicable, and a request reference. Route Handlers also use the appropriate HTTP status; Server Actions return the equivalent application error information. Framework control flow and unexpected server exceptions are handled at their appropriate boundaries without exposing raw exceptions, secrets, or unrelated records.

| Failure category | Interface behaviour |
| --- | --- |
| Validation | Identify the relevant input errors so the user can correct the submission. |
| Authentication | Explain that sign-in or the applicable identity check is required. |
| Permission | Refuse the operation without exposing unauthorised record contents. |
| Stale draft or conflicting repeat | Explain the conflict, preserve saved work, and require the user to use the current version. |
| Budget | Explain that further paid work is unavailable under the current spending allowance; saved records remain accessible. |
| Service | Explain the unavailable or failed operation and provide a safe next step without treating an uncertain outcome as success. |

The request reference connects the visible failure to appropriately restricted diagnostic records. It is not an authorisation token. Recovery uses the saved job or operation identity where available; a lost response does not justify silently duplicating a write or paid request. Recovery follows the retry and deadline rules below; executable workflow delivery is tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).
~~~
DATA_42402f29_END

## SYSTEM_DESIGN: Job status and polling

- source: docs/SYSTEM_DESIGN.md#job-status-and-polling
- type: api-contract
- content:

DATA_6ee49db3_START
~~~text
| Application job state | Meaning |
| --- | --- |
| `queued` | The job and queue delivery reference were durably accepted and await execution. |
| `running` | A worker is processing the job. |
| `succeeded` | The validated result and terminal status were committed. The result still follows its professor-review or student-acceptance workflow. |
| `failed` | The job ended unsuccessfully, with an explained failure and an appropriate recovery option. |

Timeouts and stale-input failures are explained failure causes rather than additional top-level states. The claim, deadline, and recovery rules below prevent stale work from replacing a terminal outcome.

While the job screen is visible and online, request authorised status every two seconds. Pause polling while the screen is hidden or offline, resume when it returns, and stop after success or failure. Reconnecting reads the existing job; it does not automatically start a new paid request. A status-request failure does not itself mark the underlying job as failed.

Status responses expose only the caller-authorised state, result reference, and safe failure or recovery information. Application job status is authoritative for the interface; queue delivery metadata is not a separate source of user-visible truth.
~~~
DATA_6ee49db3_END

## SYSTEM_DESIGN: Atomic writes and safe repeats

- source: docs/SYSTEM_DESIGN.md#atomic-writes-and-safe-repeats
- type: protocol
- content:

DATA_ef0a4fe2_START
~~~text
Related database state changes commit together. Shared backend rules prepare the authorised operation; narrow transactional database operations enforce the applicable record and version constraints. Database atomicity does not extend across an OpenAI call, an identity-service action, or a file transfer. Those interactions require their own persisted processing and recovery flows.

| Operation | Approved consistency boundary |
| --- | --- |
| Course publication | Check the current draft revision, lesson review, reviewed assessments, and complete policies before freezing the published version and selecting it for new enrollments. A stale or incomplete publication request does not replace the existing published version. |
| Assessment finalisation | Verify attempt ownership, the applicable reviewed assessment version, and valid complete answers. Persist submitted answers, backend-calculated results, and topic outcomes consistently. Repeated submission uses the attempt identity and preserves the existing authoritative result. |
| Course completion | Evaluate the student's pinned version, stored lesson and assessment evidence, and prerequisite completions. Create the unique verified completion record atomically. The badge is derived from that same record, with no separate award write. |
| Path acceptance | Verify ownership, explicit student acceptance, and a valid revision against the current catalogue before updating the selected accepted revision and its acceptance metadata together. Catalogue conflicts follow the recommendation rules below. |
| Job creation | Persist the application job and enqueue its identifier together. Scope its request key to the owner and operation so a repeated creation request does not create another job. |

Use existing record identities and uniqueness constraints for repeat safety. Introduce request keys where work creation lacks a natural stable operation identity. A conflicting reuse of an identity or request key must not apply different data to the original completed operation.

Database commands check the relevant current record and version. They do not create an independent implementation of grading, completion, publication, or graph rules alongside the shared backend owners. Database operation definitions belong to DATA_MODEL.md; their executable implementation is tracked in [OI-014](../../OPEN_ITEMS.md#oi-014).
~~~
DATA_ef0a4fe2_END

## SYSTEM_DESIGN: Saved-draft revision checks

- source: docs/SYSTEM_DESIGN.md#saved-draft-revision-checks
- type: protocol
- content:

DATA_b7cd5c5d_START
~~~text
An authoring job captures the saved draft revision on which its input is based. Before applying generated content, the backend compares that revision with the current saved revision.

- If the revision still matches and validation succeeds, the result can become the editable draft result for professor review.
- If the professor has saved newer work, the late result cannot overwrite it. Report stale input and preserve the current draft; a fresh request uses the current content.
- Failures preserve original files, saved drafts, prior results, and accepted paths. An automatic non-AI retry retains its original input and revision guard; an explicit new authoring request captures the intended current input. Neither can replace a newer version silently.

Published content and historical results retain the version-preservation rules in DATA_MODEL.md. AI processing never publishes a course or accepts a student's path by itself.
~~~
DATA_b7cd5c5d_END

## SYSTEM_DESIGN: Course authoring and review

- source: docs/SYSTEM_DESIGN.md#course-authoring-and-review
- type: protocol
- content:

DATA_aa4133a1_START
~~~text
The owning professor's text-course flow is extraction confirmation, editable course drafting, lesson review, assessment drafting and review, explicit policy completion, then publication. Manual text authoring starts with an editable draft without requiring an imported source. AI course generation uses only the confirmed, validated source material. AI assessment generation requires a reviewed text-course version and returns editable questions, answers, explanations, and lesson references.

Generation results must match the source and target version, pass their runtime schemas and reference checks, and satisfy the saved-draft revision guard before they are applied. Missing or invented source/lesson references are rejected. Generated content remains unreviewed until the professor confirms it. Video-course assessments are authored manually; both the interface and backend refuse AI assessment generation for video courses.

| Draft change | Review consequence |
| --- | --- |
| Lesson content or its source | Clear the affected course review and assessment reviews that depend on that lesson. |
| Question, option, answer key, explanation, topic association, or lesson reference | Clear the affected assessment review. |
| Prerequisites or completion policy | Clear the affected course/policy review. |
| Assessment passing, attempt, required-status, or feedback policy | Clear the affected assessment/policy review. |

Review confirmations are bound to the reviewed draft/version. Publication rechecks current confirmations and policies; it cannot reuse an invalidated confirmation after a relevant edit. Authorised administrative edits follow the same invalidation rules and do not count as the professor's review.

Publication requires the reviewed course, at least one reviewed assessment, and complete applicable policies. The professor publishes their own course without a separate administrator approval step. Changes to published material use a new version; existing enrollments, attempts, results, and completed-course evidence keep their original versions. Archiving and unpublishing follow DATA_MODEL.md's distinct access and history rules.
~~~
DATA_aa4133a1_END

## SYSTEM_DESIGN: Completion and assessment policies

- source: docs/SYSTEM_DESIGN.md#completion-and-assessment-policies
- type: protocol
- content:

DATA_464a74e3_START
~~~text
| Published setting | Approved responsibility |
| --- | --- |
| Required lessons | The professor explicitly selects the required lessons for the course version. Student confirmation of each required lesson supplies its lesson-completion evidence. |
| Required assessments | The professor explicitly selects the assessments required for completion. Each required assessment needs a permitted passing attempt belonging to the student's enrolled version. |
| Passing percentage | The professor supplies the assessment threshold before publication. No universal percentage is inserted. |
| Attempt rule | The professor supplies the permitted attempt limit or explicitly chooses unlimited attempts. No missing value silently means unlimited. |
| Answer-feedback timing | The professor supplies the release rule before publication. The backend controls disclosure of answers and explanations under that published rule. |

These settings are validated, versioned policy payloads and relationships owned by DATA_MODEL.md. They reference only lessons and assessments belonging to the applicable course version. Incomplete or inconsistent policies block publication rather than receiving guessed values. The course-specific inputs are tracked in [OI-011](../../OPEN_ITEMS.md#oi-011) and must be supplied before the relevant publication and acceptance milestones.

The backend validates a lesson-confirmation request against the student, enrollment, lesson version, and published policy before recording it. This records a student acknowledgement. Assessment results supply the separately graded readiness evidence; the browser cannot declare an overall course complete or issue its badge.

Grading uses the reviewed answer key and the one-point scoring rules in DATA_MODEL.md. Compare the retained counts with the published passing percentage using exact arithmetic: `100 × correct_count >= passing_percentage × question_count`. A published assessment has a valid nonzero question count. Display rounding never changes this comparison. Finalising the same attempt again preserves its authoritative result; concurrent requests cannot bypass the applicable attempt rule.

For each required assessment, at least one permitted passing attempt in the enrolled version remains qualifying even if a later attempt fails. This eligibility is separate from the most-recent-attempt selection used for new recommendations. Answer keys remain protected; a student-facing question or result response discloses only what the current operation and published feedback rule permit.
~~~
DATA_464a74e3_END

## SYSTEM_DESIGN: Student learning and verified completion

- source: docs/SYSTEM_DESIGN.md#student-learning-and-verified-completion
- type: protocol
- content:

DATA_44115e6d_START
~~~text
An approved student can bookmark and enroll in an available course immediately. Neither an unfinished diagnostic nor unmet prerequisites block enrollment, study, or permitted assessment attempts. New enrollment uses the current published version, with the recommendation-version confirmation described below when applicable. An existing enrollment retains its pinned version.

The student studies lessons, records the applicable confirmations, and submits complete assessment answers. The shared backend grades against the exact assessment version and preserves the answers, results, and topic evidence. Required prerequisite course completions count across later revisions, under DATA_MODEL.md.

When completion is checked, the learning-records backend reads the stored lesson confirmations, qualifying assessment passes, and prerequisite completions. If a condition is missing, explain it and preserve already-earned results. If all published conditions are satisfied, create or return the unique verified student/course completion atomically. The badge is the read-only projection of that record. Dashboards, progress views, professor-owned course views, and every saved path read the same authorised learning records.

Path acceptance, replacement, hiding, or administrative archiving does not change the underlying enrollment, progress, result, completion, or badge. Professor progress access is restricted to their own courses and the information needed to monitor those enrollments.
~~~
DATA_44115e6d_END

## SYSTEM_DESIGN: Private video lessons

- source: docs/SYSTEM_DESIGN.md#private-video-lessons
- type: nfr
- content:

DATA_a317a6e1_START
~~~text
Video lessons use private MP4 uploads capped at 25 MiB per video (26,214,400 bytes), separate from the document-import limit. Use the browser's native video player and authenticated Next.js file requests. Support authorised range requests for playback and seeking; every new transfer follows the live-session and current-access boundary above. The implementation must verify media type, actual size, playback, and seeking with the reference browsers and prepared sample files.

Each lesson associates its video with captions, a descriptive transcript, and the necessary description of visual information. Native caption tracks use browser-supported caption files, with protected access; transcripts use the approved safe text-rendering rules. Review the content and keyboard/player behaviour against the [W3C media guidance](https://www.w3.org/WAI/media/av/). A player choice alone does not establish accessibility conformance.

Private file metadata records the video and caption objects and their lesson associations. Access to a published lesson grants only its authorised media references, not unrelated original imports. Storage and transfer usage must fit available free allocations; [OI-006](../../OPEN_ITEMS.md#oi-006) governs any additional paid service before cost is incurred. Video assessment authoring remains manual.
~~~
DATA_a317a6e1_END

## SYSTEM_DESIGN: Recommendation evidence

- source: docs/SYSTEM_DESIGN.md#recommendation-evidence
- type: api-contract
- content:

DATA_e71ad301_START
~~~text
A recommendation request requires an approved student with a completed diagnostic. Every completed diagnostic score qualifies; lower readiness guides foundation courses and support rather than permanently excluding a supported specialisation. The backend prepares the relevant context from that student's authorised records. Client-supplied grades or completion claims do not replace stored evidence.

| Evidence | Approved selection and snapshot |
| --- | --- |
| Interests | Relevant current interests, their source references, and recorded update times. |
| Claimed skills | Relevant current claims and their source references and times, explicitly labelled self-reported. |
| Diagnostic | The latest completed diagnostic attempt, its assessment version, completion time, correct/total counts, and recorded topic outcomes. An unfinished retake does not replace it. |
| Course performance | The most recent completed attempt for each course assessment, including its assessment/course version, completion time, correct/total counts, topic outcomes, and recorded passing outcome where applicable. Unfinished attempts are excluded. |
| Verified completions | Course completion identities, course/version references, and completion times. These remain distinct from the selected recent assessment results. |

Each snapshot entry has a revision-local evidence reference, its source kind and record reference, the relevant recorded time, and the minimum task-relevant values. The backend records when the snapshot was prepared. Assessment and content version references preserve the meaning of the evidence. Actual field validation must distinguish these evidence kinds rather than accepting arbitrary client-provided context.

Missing evidence means unknown; it is not a fabricated zero or failed result. A later failed assessment attempt does not erase a verified course completion. Topic results establish assessed readiness within the reviewed questions, not practical programming proficiency. The choice of recent assessment evidence does not change the professor's authoritative passing or completion policy. A universal readiness threshold is not introduced here.

Only necessary personalisation information reaches OpenAI. Names, email addresses, credentials, tokens, and protected assessment keys are not needed for path generation. Evidence references resolve only to the prepared, student-owned snapshot. Snapshot content and the accepted recommendation remain unchanged when the student later edits interests, retakes the diagnostic, or earns new results; those changes inform a new explicitly requested recommendation.
~~~
DATA_e71ad301_END

## SYSTEM_DESIGN: Learning-path graph contract, version 1

- source: docs/SYSTEM_DESIGN.md#learning-path-graph-contract-version-1
- type: api-contract
- content:

DATA_c01a191b_START
~~~text
One versioned graph format is used for validated generation results, previews, and saved-path serialisation. The following fields define the approved initial contract; required arrays are present even when their permitted contents are empty.

| Field | Type and meaning |
| --- | --- |
| `schema_version` | Integer `1`; unsupported versions are rejected. |
| `specialisation_id` | Reference to one of the twelve supported specialisation records. |
| `nodes` | Nonempty array of course nodes with the fields below. |
| `edges` | Array of prerequisite edges with the fields below. It may be empty when no included prerequisite edge is required. |
| `explanation` | Nonblank overall explanation connecting relevant interests, claims, assessed readiness, support needs, and the course sequence. |
| `evidence_refs` | Array of revision-local string references to supporting entries in the backend-prepared evidence snapshot. |
| `catalogue_gaps` | Array of nonblank descriptions of relevant missing course coverage; empty when no gap is identified. A gap explanation does not waive graph-validity rules. |

Each node contains `course_id`, `course_version_id`, a positive integer `position`, a nonblank `reason`, and supporting `evidence_refs`. Each edge contains `from_course_id` and `to_course_id`, directed from the prerequisite to its dependent course. Course identities and positions are unique within a revision; node references identify actual published versions belonging to their stated courses. For an existing enrollment, the applicable version remains pinned; a proposed new enrollment uses the current published version.

The backend assigns path/revision identities and lifecycle metadata. The model does not choose ownership, acceptance state, progress, grades, permissions, or completion. Evidence references in the overall explanation and nodes must resolve to the prepared snapshot; unknown or unrelated references are rejected. Explanations are untrusted display content and must not execute markup or instructions.

Relational path nodes and edges remain the canonical graph under DATA_MODEL.md. Serialisation produces this contract from those records; there is no second independently editable graph JSON store. Explanation, specialisation, catalogue-gap, and evidence metadata belong to the same immutable revision. Current progress, prerequisite satisfaction, and availability are joined from authoritative learning and catalogue records for display rather than embedded as mutable graph truth. Diagram and list views use the same revision and live status.

### Validation and preview

The shared recommendation backend applies the following checks before a graph can become a preview:

1. Validate the supported contract version, required fields, types, and identifiers with Zod.
2. Resolve the specialisation, course/version associations, and evidence references against the authorised prepared context. Recommended courses must be eligible published catalogue entries; unknown, archived, or unavailable new recommendations are rejected.
3. Reject duplicate course nodes, duplicate positions or edges, missing edge endpoints, and self-links.
4. Check the prerequisite requirements of the referenced course versions. Each prerequisite is supported by a verified completion or an earlier included node and the corresponding prerequisite edge. Edges must agree with those requirements; previously verified completions count across later course revisions.
5. Reject circular dependencies and any edge that contradicts the stated sequence. A catalogue-gap description cannot excuse an omitted unmet prerequisite.
6. Persist the validated immutable revision, graph records, explanation, and evidence snapshot consistently, then expose it for student preview. It is not an accepted saved path yet.

Structured outputs enforce response shape; the backend still handles refusals, incomplete responses, API failures, and business checks. See the [OpenAI structured-output documentation](https://developers.openai.com/api/docs/guides/structured-outputs). Valid references and ordering do not independently establish educational quality; faculty evaluation still records the material actually reviewed. If catalogue coverage is insufficient, explain the gap without inventing accessible courses or accepting an invalid graph.

### Acceptance and catalogue changes

The student accepts a stored validated revision by reference. Acceptance rechecks ownership, current access, course/version eligibility, prerequisites, and availability against the catalogue used by that preview. The prepared context retains the relevant catalogue version and prerequisite references for this comparison.

If a referenced course version, prerequisite requirement, or availability has changed in a way that changes the preview's applicable catalogue context, refuse acceptance of that stale preview and explain that a fresh recommendation preview is required. Preserve earlier accepted paths and stored learning records. A new paid recommendation is started only by an explicit authorised request and remains subject to the budget controls.

After acceptance, preserve the accepted graph, explanation, and evidence. Later catalogue changes appear as current status and warnings in both diagram and list views; they do not rewrite the accepted recommendation. Student-requested replacements require their own preview and acceptance. Administrative moderation follows the archive-and-reason rules rather than editing a student's accepted graph.

Before a new enrollment, compare the current published version with the recommended version. If they differ, explain the change and require student confirmation before enrolling into the current published version, or allow the student to request an updated recommendation. Existing enrollments retain their pinned versions. Version confirmation does not add a prerequisite or diagnostic gate to enrollment, study, or assessment attempts; unmet prerequisites remain conditions for course completion.
~~~
DATA_c01a191b_END

## SYSTEM_DESIGN: Import limits and extraction review

- source: docs/SYSTEM_DESIGN.md#import-limits-and-extraction-review
- type: nfr
- content:

DATA_15e18252_START
~~~text
| Bound | Approved prototype limit |
| --- | --- |
| Document-import file | 10 MiB per file (10,485,760 bytes). The private-video limit is defined separately above. |
| PDF | 30 pages, including readable, scanned, and mixed-content pages. |
| PPTX | 50 slides. |
| Extracted text | 100,000 characters per document, including DOCX. DOCX does not use an invented page-count limit. |
| Expanded DOCX/PPTX archive | 100 MiB of aggregate expanded contents (104,857,600 bytes). |
| OCR language | English (`eng`). Additional language support requires a separate decision. |

Validate actual file type and structure as well as the submitted name and media type. Enforce byte and expanded-content limits during receipt and processing rather than relying solely on claimed metadata. Reject an unsupported, invalid, or over-limit input with its reason and preserve existing drafts. Extracted text over the limit is not silently truncated to appear complete. A valid import must also satisfy the separate paid-request token bound before AI work can start.

Use native extraction where usable text is available and apply OCR where required for scanned or mixed material. The approved officeParser/Tesseract.js integration must preserve the available PDF page and PPTX slide references and identify extraction warnings or unreadable portions. DOCX uses available source structure rather than fabricated page numbers. The selected parser's [OCR configuration and abort support](https://github.com/harshankur/officeParser) must be verified with the pinned implementation version; choosing the library does not establish import quality.

Show the extracted material, source references, and unreadable-content warnings to the owning professor. Require confirmation of the usable extraction before course generation, and retain the confirming actor and time for that extraction run. Partial extraction is not permission to invent missing text. If no usable content is extracted, fail clearly and preserve the original; the professor can provide a readable replacement or author the course manually. Confirmation does not count as the later lesson or assessment review needed for publication.
~~~
DATA_15e18252_END

## SYSTEM_DESIGN: Worker separation and CPU limits

- source: docs/SYSTEM_DESIGN.md#worker-separation-and-cpu-limits
- type: nfr
- content:

DATA_1619e606_START
~~~text
| Logical work lane | Work | Approved concurrency |
| --- | --- | --- |
| Recommendations | Personalised path generation and validation before preview. | One independently scheduled recommendation slot. |
| Authoring | Imports, conversion, OCR, course drafting, and assessment drafting. | One authoring slot; at most one CPU-heavy authoring/OCR job at a time. |

CPU-heavy execution must be isolated from recommendation scheduling so that a long import does not occupy the recommendation slot. This is separation within the approved Node.js/TypeScript worker arrangement, not an additional hosted service. OCR-library parallelism must also respect the CPU limit. Actual thermal behaviour and latency require measurement on the reference machine.

Queue messages reference the canonical application job. Workers read that record and apply current authorisation and ownership rules rather than trusting an arbitrary queue payload as permission.

```mermaid
sequenceDiagram
    participant User
    participant Backend as Next.js backend
    participant DB as Hosted Postgres and Queues
    participant Worker as Relevant worker lane
    User->>Backend: Request processing
    Backend->>Backend: Authorise and validate
    Backend->>DB: Persist job and enqueue identifier atomically
    DB-->>Backend: Job receipt
    Backend-->>User: Processing acknowledgement
    Worker->>DB: Claim delivery and load canonical job
    Worker->>Worker: Check authority and process input
    Worker->>Backend: Use shared rule implementations
    Note over Worker,Backend: Shared implementation call, not a required HTTP hop
    Worker->>DB: Commit validated result and application status
    Worker->>DB: Acknowledge queue delivery
    User->>Backend: Request authorised job status
    Backend->>DB: Read canonical job and result
    Backend-->>User: Reviewable result or explained failure
```

The worker acknowledges delivery after the result or terminal failure is safely stored. A redelivery after a terminal commit uses the stored outcome and does not repeat a completed application write. Queue delivery guarantees do not themselves prove that an external paid request happened exactly once.

### Claims, retries, and restart recovery

Reserve a running job for thirty seconds and renew its reservation every ten seconds while work remains authorised and within its deadline. Use the database's time for claim validity. Coordinate the application claim with the Supabase Queue visibility timeout; [PGMQ supports visibility renewal](https://supabase.com/docs/guides/queues/pgmq). Queue invisibility alone does not authorise a result write.

Each claim has an execution token. Worker writes require the current unexpired claim to commit a result or change processing state. The backend can also atomically fail a nonterminal job once its persisted deadline has passed, invalidating any claim; this deadline check runs before returning job status so an absent worker cannot leave expired work displayed as still processing. If renewal fails or ownership is lost, stop local work and reject late writes. CPU-heavy local execution must stop before its authoring slot is reused. A redelivery while another valid claim exists cannot start a competing execution; a redelivery of a terminal job only acknowledges its stored outcome.

Allow at most one automatic retry for a transient non-AI failure, within the original remaining active-time and total deadline budgets. A retryable job can return from `running` to `queued`, then acquire a new claim. After the retry allowance is used, or when a non-retryable failure or deadline is reached, commit `failed` with an explained cause. Invalid input, unreadable content, stale drafts, and budget refusals do not trigger automatic retries.

Paid AI calls have no automatic retry, including hidden SDK retries. Each job permits one paid request attempt; another paid attempt requires an explicit authorised user request, a new job/request identity, and a new budget reservation. Repeated delivery of the same job cannot authorise that extra call. Invalid generated output and incomplete responses are explained failures, not triggers for an unapproved repair call.

After a worker restart, inspect canonical job state, deadline, claim validity, and paid-call records before recovery. Expired non-AI work can use its remaining automatic retry allowance. A job whose paid request may already have been submitted must not automatically submit it again. Preserve the uncertain reservation and report an explained failure until the call's charge can be reconciled. A recorded successful result can be committed under a valid claim without another paid call only while the job remains nonterminal and within its deadline.

Terminal states do not reopen automatically. An expired or failed job's late response cannot overwrite a draft, create a new accepted path, or silently become success. Its paid-call usage can still be reconciled independently in the protected spending ledger. Interface polling follows the approved two-second visible-screen interval and does not itself resubmit work.
~~~
DATA_1619e606_END

## SYSTEM_DESIGN: Timing boundaries

- source: docs/SYSTEM_DESIGN.md#timing-boundaries
- type: nfr
- content:

DATA_5444e051_START
~~~text
| Job kind | Approved deadline |
| --- | --- |
| Recommendation | Acknowledge within one second, target a validated result within thirty seconds at p95, and provide the required failure/retry state at sixty seconds without a usable result, following NFR-PERF-02. Queue waiting and validation are included. |
| Extraction/OCR | At most five minutes of cumulative active extraction/OCR work per job, including any permitted retry. |
| AI course or assessment authoring | At most two minutes of active AI authoring work per job. |
| Every authoring job | Finish or fail within ten minutes of durable acceptance, including queue waiting and active processing. The shorter applicable active-time bound still applies. |

Persist the acceptance time, total deadline, active-time consumption, and execution timing needed to enforce these bounds across claims and restarts. Retries do not reset the clocks. Do not begin expired work or commit a usable result after its deadline. Cancellation of an external request is best effort and does not prove that it was unbilled; uncertain charges retain their reservations.

An acknowledgement means the job was accepted, not that generation succeeded. Existing saved paths and learning records remain available when processing fails or times out. Performance targets remain unverified until measured under a documented workload.
~~~
DATA_5444e051_END

## SYSTEM_DESIGN: AI request bounds

- source: docs/SYSTEM_DESIGN.md#ai-request-bounds
- type: nfr
- content:

DATA_ecf36814_START
~~~text
Use Standard text requests with the selected `gpt-6-luna` model and `low` reasoning effort. The [model documentation](https://developers.openai.com/api/docs/models/gpt-6-luna) describes the supported effort setting; these prototype bounds are application choices, not the model's full context limits.

| Workflow | Maximum complete input | Maximum output |
| --- | ---: | ---: |
| Recommendations | 24,000 tokens | 6,000 tokens |
| Course or assessment drafting | 48,000 tokens | 12,000 tokens |

Input counting includes instructions, source or evidence context, catalogue data, schemas, and request-structure overhead. Count the exact prepared request using a verified Responses-compatible method; [OpenAI documents input-token counting](https://developers.openai.com/api/docs/guides/token-counting) for this purpose. Do not substitute an unchecked character-to-token estimate or add hidden context after counting. The output cap includes visible output and non-visible generated tokens, including reasoning, as described in the [Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create).

Refuse an over-limit request with an explained input error before paid generation. Do not silently truncate a source, drop required prerequisite context, or split it into additional paid calls. If a response reaches its output limit or is otherwise incomplete, preserve saved work and report a failure; no automatic paid continuation or repair call is authorised. Quality and latency evidence is tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md).
~~~
DATA_ecf36814_END

## SYSTEM_DESIGN: OpenAI spending and test arrangement

- source: docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement
- type: nfr
- content:

DATA_24e94f3a_START
~~~text
The provider, model, and dated pricing baseline are in TECH_STACK.md. The $5 total allocation covers testing and demonstration combined. Budget reservations and actual or unresolved paid-call records are part of DATA_MODEL.md.

| Purpose | Approved USD ceiling or held amount | Release rule |
| --- | ---: | --- |
| Live testing and rehearsals | $0.50 | Available for controlled live verification. |
| Demonstration | $0.50 | Reserved for the demonstration; testing cannot consume it. |
| Contingency | $0.50 | Held back until the project owner approves its release. |
| Unallocated | $3.50 | Unavailable for paid work until the project owner approves an allocation. |
| Total | $5.00 | One allocation across testing and demonstration. |

These are spending ceilings, not usage targets. The initial released ceilings total $1.00; the other $4.00 is held. Any later release reallocates the existing $5 rather than increasing it. The spending phase and allocation settings are trusted project-owner configuration; a browser request cannot relabel testing as demonstration work or change the ceilings. Bind each call to its applicable phase. Reconcile usage already attributable to this allocation before enabling new paid work.

Routine automated tests in `eCSkwela-test` use mocked AI responses. Controlled live checks must run through `eCSkwela` and provide successful integration evidence for each AI workflow before the relevant acceptance claim; their execution is tracked in OPEN_ITEMS.md. One authoritative real-spending ledger in `eCSkwela` covers those checks and the demonstration. Test fixture budgets do not authorise paid requests, and test resets or reseeding must not erase the real ledger. Mocked responses, replays, and live evidence remain clearly labelled.

Before each paid attempt, atomically reserve its maximum estimated billable cost against the applicable released phase ceiling and the governing allocation, including other outstanding reservations. Refuse work that would exceed either limit. Record actual usage and the pricing basis, reconcile the charge, and release only the unused reservation. If a charge is uncertain, retain its reservation until resolved; an uncertain outcome is not permission for a free retry. Every additional paid attempt requires its own recorded reservation.

Before dispatch, bind the complete prepared request, token count, output cap, model/options, and current applicable pricing to its reservation. Use exact USD arithmetic and round reservations conservatively; the estimate covers the full counted input and maximum billed output at the applicable rates, including cache-write or other applicable pricing rather than assuming a cache discount. Do not send the paid request if its price basis or remaining allowance cannot be established. Release unused funds only after the actual charge is known. Reasoning tokens already included in billed output are not added a second time.

Paid requests follow the one-attempt-per-job rule above; automatic paid retries are disabled. Record actual or unresolved usage separately from user-visible job success, including failed and timed-out calls that may have incurred cost. Existing saved records remain available after a budget refusal. Implementation and provider-usage evidence are tracked in [OPEN_ITEMS.md](../../OPEN_ITEMS.md); the approved control design alone does not establish enforcement.
~~~
DATA_24e94f3a_END

## SYSTEM_DESIGN: Open items

- source: docs/SYSTEM_DESIGN.md#open-items
- type: protocol
- content:

DATA_67c94a65_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. The approved workflows and contracts above remain their technical definitions. This documentation edit does not establish runtime correctness, current live pricing, or acceptance success.
~~~
DATA_67c94a65_END
