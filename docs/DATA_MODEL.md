# eCSkwela data model

**Status:** Approved data-model baseline. Delivery status and human inputs are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

**Document version:** 1.4

**Last updated:** 2026-11-21

## Purpose and ownership

The data model preserves the distinction between student claims and assessed evidence, the versions associated with learning results, and the independence of course achievements from saved paths.

[GOALS.md](../GOALS.md) and [REQUIREMENTS.md](REQUIREMENTS.md) own scope and required behaviour. [ARCHITECTURE.md](../ARCHITECTURE.md) owns component and rule responsibilities. [TECH_STACK.md](TECH_STACK.md) owns the selected database, identity, storage, queue, and migration technologies. This file owns entity relationships, stored fields, constraints, database conventions, and migration history. [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) owns detailed request flows and the versioned path JSON contract.

The logical relationships and record catalogue describe the approved prototype model. The identity catalogue also records the physical constraints and supporting records implemented in Phase 1. SYSTEM_DESIGN.md owns workflow contracts and limits. See [OPEN_ITEMS.md](../OPEN_ITEMS.md) for implementation, operational work, content inputs, and evidence.

Entity diagrams show logical relationships. Derived badges and the evidence-snapshot component do not imply additional mutable award tables or a second graph store; the principal record catalogue defines their approved representation.

## Systems of record

| System | Authoritative records |
| --- | --- |
| Supabase Auth | Authentication identities, credentials, identity verification, sessions, and authentication factors. Application tables reference the managed user identity; they do not duplicate passwords or authentication secrets. |
| Application records in Supabase Postgres | Profiles, applications and access state, learning content and versions, student evidence and achievements, paths, job status, audit records, and AI usage. Record details are defined only as approved below. |
| Private Supabase Storage | Original imports and other uploaded file bytes. Application records preserve ownership and source associations. |
| Supabase Queues | Job delivery metadata. Application job records separately own user-visible processing state and results. |

## Approved identity model

| Entity | Purpose and relationships |
| --- | --- |
| Application profile | Exactly one application profile per eCSkwela Supabase Auth identity, linked through the Auth user's primary key. Stores the required full name and persists through permitted role changes. |
| Account application | Belongs to an application profile and records a requested student or professor role and the administrator's decision. Application history remains separate from current account access. |
| Account access state | An approved account has one active role: student, professor, or administrator. Approval and suspension are distinct conditions. Authorisation fields use protected server-only records, separate from user-editable profile fields. |

An application profile has one identity and retains its application history. Phase 1 allows one application per profile. The application records the requested role and the decision, while protected access records hold the assigned role and current status. Administrator provisioning remains restricted to trusted setup or an authorised administrator, and role changes preserve historical learning records. See FR-AUTH-01–04 and FR-ROLE-01–04.

A unique identity reference prevents duplicate profiles. The provisioning and recovery workflow must also ensure a profile exists before protected application use; a foreign key alone does not guarantee that every Auth identity has a corresponding application profile. [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) defines the approved email-verification, application-approval, recovery, administrator TOTP, and live-session boundaries. Provisioning and access-policy delivery is tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

### Registration fields

| Required input | Storage responsibility |
| --- | --- |
| Full name | Application profile. Phase 1 trims the name and limits it to 200 UTF-16 code units. |
| Email | Supabase Auth identity and its verification workflow. |
| Password | Supabase Auth credential handling; no application password copy. |
| Requested student or professor role | Account application. The request does not grant the role. |

Interests and claimed skills can be completed after registration. Approval, suspension, and deactivation remain backend-controlled access conditions. Deactivating an account removes protected access while retaining its identity and learning history during the prototype; the current restriction applies to the next protected operation.

## Approved course and version model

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

## Approved topics, specialisations, and claims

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

## Approved assessments and attempts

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

## Approved saved-path storage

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

The relational graph storage is approved. [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) defines the approved version-1 JSON contract, evidence selection, validation, stale-preview refusal, immutable accepted paths, and confirmation when a new enrollment's version differs from its recommendation.

## Sources, processing, spending, and audit

| Record group | Purpose and relationships |
| --- | --- |
| Original files | Identify private stored objects, their owners, verified file metadata, and the material retained for professor review. |
| Extraction runs and source segments | Associate processing outcomes, extracted text, available page or slide references, and unreadable portions with the original file and processing job. DOCX positions use available source structure rather than invented page numbers. |
| Lesson source references | Connect draft and published lessons to their source segments, preserving provenance through course versions. |
| Processing jobs | Associate the requesting user, task, source and target versions, input revision, processing state, queue reference, and result or failure. The application record owns user-visible status; the queue owns delivery metadata. |
| AI calls and budget reservations | Associate each paid request or retry with its job, model, provider request reference, usage, pricing basis, reserved cost, and actual cost or unresolved outcome. Spending records use exact USD amounts. |
| Administrative audit events | Preserve the actor, action, affected record identifier, time, and required moderation reason. History is append-only through authorised operations. |

Answer keys, access-control records, spending records, and audit history use protected server-only storage. Authorised backend operations provide access. Private data is not copied into ordinary logs; audit metadata and AI context contain only what the relevant task requires.

The $5 allocation covers OpenAI testing and demonstration combined. Separate database environments do not each receive another $5 allocation. [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) defines the approved phase ceilings and the authoritative real-spending ledger in `eCSkwela`; routine AI tests in `eCSkwela-test` use mocks. Fixture budgets cannot be treated as additional real spending permission, and test resets must preserve the real ledger.

## Principal record catalogue

IDs and references are UUIDs unless a provider owns their representation. Event times use `timestamptz`; lifecycle states are constrained text. Integers represent orders, version numbers, and question counts. `?` below means a value may be absent until the applicable workflow supplies it. Mutable records include update tracking; historical content and events retain their applicable version and event time.

The `private` schema below is server-only and excluded from direct Data API exposure. Protected operations require deliberately scoped backend access; placing a table in a private schema does not itself authorise a caller. Client-exposed application tables require explicit grants and RLS. Narrow database operations provide the needed access and atomic writes without exposing protected tables wholesale. Database grants, RLS, and function privileges follow this model; operation-level authorisation follows [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#protected-operation-boundary). Implementation is tracked in OPEN_ITEMS.md.

### Identity and personalisation

| Record | Principal fields | Integrity requirements |
| --- | --- | --- |
| `profiles` | `id`, `full_name`, `created_at`, `updated_at` | Primary key `id` references the Auth user. The name is nonblank and at most 200 UTF-16 code units. Current approved access and ownership govern profile reads and full-name updates. |
| `private.account_access` | `profile_id`, `role?`, `approval_status`, `account_status`, `administrator_factor_id?`, `updated_at` | One access record per profile. Approved access requires a valid assigned role and an active account. Administrative access also requires a live session verified with the bound Auth factor. |
| `account_applications` | `id`, `profile_id`, `requested_role`, `status`, `reviewed_by?`, `reviewed_at?`, `created_at` | At most one application per profile in Phase 1. Requested role is student or professor. Reviewed decisions retain the authorised reviewer and time in protected columns. Applicant reads select permitted fields under row-level security. |
| `private.applicant_rejection_reasons` | `application_id`, `reason` | One applicant-facing reason per rejected application. The stored reason has 1–500 characters after trimming. Scoped operations return it to the applicant or authorised administrator. Legacy decisions without a row use the default rejection message. |
| `private.administrator_provisioning_operators` | `user_id` | Trusted setup registers the Auth identities permitted to authorise administrator provisioning. |
| `private.administrator_setup_authorizations` | `id`, `operator_id`, `operator_session_id`, `target_id`, `reason`, `expires_at` | Ties the setup reference and target to a live registered operator session. The authorisation expires after 15 minutes and is consumed when assignment succeeds. The audit event records the operator. |
| `private.password_recoveries` | `handle_digest`, `token_fingerprint`, `session_id`, `form_id`, `sealed_session?`, `expires_at` | Unique handle digest, token fingerprint, and Auth session reference. The record holds encrypted Auth authorisation for one form until the earlier of ten minutes or token expiry. Claiming the record clears the ciphertext and keeps the fingerprint until expiry. |
| `specialisations` | `id`, `slug`, `name` | Unique slug; seed the twelve supported areas defined in REQUIREMENTS.md. |
| `topics` | `id`, `slug`, `name` | Unique slug and nonblank label; reviewed mappings supply the educational meaning. |
| `student_interests` | `id`, `student_id`, `text`, `topic_id?`, `updated_at` | Student ownership, nonblank text, optional canonical topic. Preserve unmatched interests. |
| `student_claimed_skills` | `id`, `student_id`, `text`, `topic_id?`, `updated_at` | Student ownership and optional topic mapping. These records are claims, not assessed results. |

Email, password, verification, sessions, and authentication factors remain Auth-managed. The bound authenticator ID is a reference to an Auth factor. The recovery record holds a temporary authorisation to update the Auth password and uses a live Auth session check before it can be claimed. An application can be pending, approved, or rejected. Current access separately records approval and active, suspended, or deactivated account status. See the [identity workflow](SYSTEM_DESIGN.md#identity-verification-and-recovery) and [administrator MFA](SYSTEM_DESIGN.md#administrator-mfa).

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
| `extraction_runs` | `id`, `source_file_id`, `job_id`, extractor/version metadata, outcome and warnings, processing times, `corrected_text`, `review_revision`, `confirmed_revision`, `confirmed_by`, `confirmed_at` | Retains each processing outcome and its source. A retry preserves the original object and prior outcome. A saved correction advances the review revision and clears confirmation. Course generation requires the owning professor's confirmation of the current review revision under SYSTEM_DESIGN.md. |
| `source_segments` | `id`, `extraction_run_id`, `position`, `text`, `page_number?`, `slide_number?`, extraction method and warnings | Ordered within the extraction. Available page/slide references are positive and correspond to the source format. Unreadable portions remain identifiable. |
| `lesson_source_refs` | `lesson_id`, `source_segment_id` | Unique association, with source access checked independently of lesson access. |
| `processing_jobs` | `id`, `owner_id`, `kind`, `request_key`, `retry_of_job_id?`, source/target references, input draft revision, state, queue reference, result/failure metadata, non-AI retry count, execution token and claim expiry, acceptance/deadline/execution times, cumulative active time | Owns application processing status. SYSTEM_DESIGN.md defines states, polling, deadlines, claim renewal, and retry rules. Only a current claim can commit; internal claim metadata remains restricted to the backend. Explicit paid retries link to their prior job. Request keys prevent duplicate job creation within the owner's operation scope. Native queue identifiers retain their provider type. Version/revision checks prevent stale results from replacing newer saved work. |
| `private.ai_budgets` | `id`, allocation scope, USD limit, demonstration reserve and spending-phase settings | One governing allocation for the prototype's real paid work. The approved total is $5; SYSTEM_DESIGN.md owns phase ceilings, held amounts, release rules, and the real-ledger environment. Delivery status is tracked in OPEN_ITEMS.md. |
| `private.ai_calls` | `id`, `job_id`, `budget_id`, `spending_phase`, paid-attempt reference, model, provider request reference, usage and pricing snapshots, reserved/actual USD amounts, outcome and times | Retains a reservation for each proposed paid call and records its actual or unresolved outcome. The phase binds the call to its applicable released ceiling. Costs and token counts are nonnegative. At most one paid attempt per job; a user-requested paid retry uses a new job linked to the prior operation and the same governing budget. Queue redelivery does not authorise another paid attempt. |
| `private.audit_events` | `id`, `actor_id`, `action`, `target_type`, `target_id`, `reason`, `metadata`, `created_at` | Append-only administrative history. New Phase 1 application decisions record the reviewer and new administrator assignments record the registered operator. Retains identifiers and reasons even when a permitted draft deletion removes its target. Keep metadata limited to the operation. |

Version-scoped foreign keys, including composite foreign keys where needed, must enforce that course versions, lessons, questions, options, attempts, and path nodes belong to their stated parents. Required supporting version references belong in the actual migration. Uniqueness, foreign keys, and ordinary value checks are database constraints; cross-record scoring, publication, prerequisite, and graph rules retain their shared backend owners and transactional safeguards.

## Approved constraints and preservation rules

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

These are approved model constraints and preservation requirements. [OPEN_ITEMS.md](../OPEN_ITEMS.md) tracks their executable implementation and verification.

## Deletion and retention during the prototype

| Record group | Approved preservation policy |
| --- | --- |
| Accounts | Removal deactivates application access while retaining the identity, profile, and required history. It does not physically erase the account's learning records. |
| Saved paths | Deletion removes the path from normal saved-path use while retaining its records during the prototype. Enrollments, progress, attempts, completions, and badges remain independent. |
| Published content | Preserve course and assessment versions associated with published material and existing results. Archiving or unpublishing changes availability without erasing those versions. |
| Learning evidence | Preserve submitted attempts, answers, results, completion records, and badges. |
| Unpublished draft versions | May be permanently deleted when unreferenced, without deleting a published version or related learning history. |

Preserve the durable records listed above during the prototype. Temporary password-recovery records expire under the identity workflow and expired rows are cleared when a later recovery record is stored. Retained records and files remain subject to role and ownership checks. Post-evaluation retention and permanent-erasure procedures are deferred under [OI-032](../OPEN_ITEMS.md#oi-032).

## Database conventions and standards

| Aspect | Approved convention |
| --- | --- |
| Names | Lowercase `snake_case`, with plural table names such as `course_versions`. Foreign-key names identify the referenced entity, such as `course_version_id`; event timestamps use names such as `created_at`. |
| Application identifiers | UUID identifiers for application entities and their references. A profile uses its Supabase Auth identity's UUID. Provider-managed identifiers, including queue message identifiers, retain their native representation. |
| Event times | `timestamptz` for event timestamps, with UTC as the storage/session convention. Display converts instants to the relevant local time; the original timezone name is not retained by this type. |
| USD costs | Exact `numeric` values with sufficient fractional precision for per-token charges. Budget calculations and rounding must preserve the spending constraint; floating-point values are not the authoritative database cost representation. |
| States | Readable text values constrained to the allowed set for the relevant record. Exact state sets follow the approved workflows. Database value checks do not replace backend authorisation or transition rules. |
| Core relationships | Relational records and foreign keys for identities, enrollments, versions, attempts, course references, and canonical path nodes and edges. Use uniqueness and other applicable constraints to enforce the approved record relationships. |
| Flexible structured content | `jsonb` for flexible payloads and historical context snapshots. These payloads require their own validation and version identification; valid JSON alone does not establish a valid business record. |

UUIDs identify records; role and ownership rules govern access. Indexes, executable constraints, and exact numeric precision are physical implementation under the approved conventions, tracked in [OI-014](../OPEN_ITEMS.md#oi-014). They are not automatically missing human decisions. SYSTEM_DESIGN.md owns the corresponding workflow contracts.

## Migrations and version history

Supabase CLI-managed, version-controlled SQL migrations are approved in `TECH_STACK.md`. Generate ordered migration filenames through the installed CLI, using a descriptive snake_case change name. Preserve migration history and review the SQL and access grants. Discover commands through the installed version's help rather than assuming flags from an older CLI.

Keep reproducible sample inserts separate from schema migrations. Seeds identify sample accounts and content, cover the agreed twelve areas, and preserve the distinction between functional professor-role review and real academic evaluation. Attempts and achievements seeded as isolated test fixtures must be labelled as such and cannot be reported as actual student accomplishments. Fixture usage cannot be reported as live AI spending or independent review evidence. Credentials are not committed as seed data.

Verify migrations, constraints, role and ownership restrictions, and reproducible sample data against the approved hosted `eCSkwela-test` project identified in TECH_STACK.md. Document the target and versions actually used. Restrict test resets and seeds to that isolated target and preserve demonstration data and the real paid-call ledger. The demo release gate checks the exact release migration history and inspects the required Auth and recovery schema on the demo target. See the [release workflow](../.github/workflows/demo-release.yml).

The Phase 1 source ledger at `4c4e2bc` contains 13 SQL migrations through `20261121041442_share_password_recovery.sql`. Record the applied versions and verification for each target under OI-014 and OI-023. The table below records this document's version history. See the [source ledger](../supabase/migrations), [database work](../OPEN_ITEMS.md#oi-014), and [hosted readiness](../OPEN_ITEMS.md#oi-023).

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
| 1.4 | 2026-11-21 | Recorded the Phase 1 identity schema, administrator factor binding and provisioning, temporary recovery records, and migration ledger. |

## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. This model's approved definitions remain here. Supplying academic values and proving the implemented model are separate from defining storage; storage alone does not establish academic validation.
