# Project Requirements Specification

**Project Name:** eCSkwela

**Version:** 1.2

**Last Updated:** 2026-11-21

## Scope and constraints

eCSkwela is an AI-assisted learning-path recommendation system for computer science students at one university. Students use their interests, diagnostic results, and course performance to explore suitable specialisations and study available supplementary courses.

Courses may use lessons from official university subjects, but eCSkwela awards supplementary course completion badges and no university academic credits. Learning performance comes from eCSkwela, excluding official university grades. In this prototype, demonstrated skills mean topic readiness evidenced by diagnostics and assessments; these results do not establish practical programming proficiency.

- The users are students, professors, and administrators.
- The original demonstration target was November 27, 2026.
- The total OpenAI API testing and demonstration budget is $5.
- OpenAI is the agreed AI provider. The architecture, technology stack, initial model, and application/hosted-service arrangement are approved in [ARCHITECTURE.md](../ARCHITECTURE.md) and [TECH_STACK.md](TECH_STACK.md). Implementation and acceptance evidence are separate from those decisions.
- The project team prepares original demonstration lessons and diagnostic questions. Professor-role test accounts support functional testing. Actual faculty review is recorded separately.
- A real professor will attend the final demonstration. Early arrangements for review coverage and actual student usability participation are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md); findings must state the activities actually performed.
- Production deployment is deferred. Scalability is not a separate quality requirement for this release.

## Supported specialisations

| Number | Specialisation |
| --- | --- |
| 1 | Software Engineering |
| 2 | Artificial Intelligence |
| 3 | Machine Learning |
| 4 | Mobile Development |
| 5 | UI/UX Design |
| 6 | Web Development |
| 7 | Data Science |
| 8 | Cloud Computing |
| 9 | Game Development |
| 10 | Cybersecurity |
| 11 | Human-computer Interaction |
| 12 | Theory of Computation |

Each specialisation needs at least one small, working demonstration path. Courses may serve several specialisations, and a student's course progress is shared across their paths.

## Terms and verification

- An approved account has administrator approval to use its assigned role. Email verification and application approval are separate checks.
- A reviewed course or assessment has completed the professor-role review workflow. A test account completing that workflow does not establish independent academic validation.
- A completed diagnostic has submitted the required answers and received a backend-calculated result. There is no diagnostic passing threshold for receiving a recommendation.
- A published course has passed its publication checks and is available through the catalogue. A saved path can retain references to courses that later become unavailable, with their status shown clearly.
- A completed course satisfies its published lesson, assessment, and prerequisite requirements.
- SHALL and MUST state requirements. Every functional and non-functional requirement below has a stable identifier and acceptance criteria. Each criterion passes only when all of its THEN conditions hold. A criterion without the necessary test data or participants remains unverified.

## User roles

| Role ID | Role Name | Description & Permissions |
| --- | --- | --- |
| UR-01 | Administrator | Administrators **SHALL** be able to manage applications, accounts, roles, courses, and course drafts. Path administration **MUST** follow FR-PATH-08. |
| UR-02 | Professor | Professors **SHALL** be able to manage their own courses, drafts, and assessments and view authorised student progress in those courses. |
| UR-03 | Student | Students **SHALL** be able to manage their own bookmarks, enrollments, assessment attempts, progress, and accepted paths within the rules below. |

## User stories

| Story ID      | Title                               | Description                                                                                                                                                                          | Related Requirements                                               |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| US-AUTH-01    | Registration and application status | As an applicant, I want to register and see my application status, so that I know whether I can use student or professor features.                                                   | FR-AUTH-01, FR-AUTH-02, FR-AUTH-04                                 |
| US-AUTH-02    | Password management and sign-out    | As an account holder, I want to recover or change my password and sign out, so that I can maintain access to my account securely.                                                    | FR-AUTH-05, FR-AUTH-06                                             |
| US-ROLE-01    | Account administration              | As an administrator, I want to manage accounts and roles, so that approved users receive the appropriate access.                                                                     | FR-AUTH-03, FR-ROLE-01                                             |
| US-PROFILE-01 | Profile information                 | As a user, I want to maintain my profile, so that the system uses accurate information about me.                                                                                     | FR-ROLE-04, FR-PROFILE-01, FR-PROFILE-02                           |
| US-COURSE-01  | Course authoring and publication    | As a professor, I want to save drafts, review my courses, and publish them, so that students can study material I have checked.                                                      | FR-ROLE-02, FR-COURSE-01, FR-COURSE-02, FR-COURSE-06, FR-COURSE-07 |
| US-COURSE-02  | Document imports                    | As a professor, I want to turn lesson documents into editable course drafts, so that I can reuse teaching material and correct the conversion.                                       | FR-COURSE-03, FR-COURSE-04, FR-COURSE-05                           |
| US-ASSESS-01  | Assessment authoring and policies   | As a professor, I want to author and review assessments with explicit completion rules, so that course results follow the requirements I published.                                  | FR-ASSESS-01, FR-ASSESS-02, FR-ASSESS-03, FR-ASSESS-04             |
| US-DIAG-01    | Diagnostic completion and retakes   | As a student, I want to complete and retake a diagnostic, so that recommendations reflect my assessed topic readiness.                                                               | FR-DIAG-01, FR-DIAG-02, FR-DIAG-03                                 |
| US-LEARN-01   | Course enrollment and bookmarks     | As a student, I want to bookmark courses and enroll immediately, so that I can organise and begin my learning.                                                                       | FR-ROLE-03, FR-LEARN-01, FR-LEARN-02                               |
| US-LEARN-02   | Progress and completion             | As a student, I want to view consistent progress information and clear completion requirements, so that I know what I have finished and what remains.                                | FR-LEARN-03, FR-LEARN-05                                           |
| US-LEARN-03   | Instructor progress monitoring      | As a professor, I want to see enrolled students' progress in my courses, so that I can identify where they need support.                                                             | FR-LEARN-04                                                        |
| US-LEARN-04   | Course completion badges            | As a student, I want to receive a badge for verified course completion, so that I retain a record of that achievement.                                                               | FR-LEARN-06                                                        |
| US-PATH-01    | Explained recommendations           | As a student, I want to receive an explained path made from available courses, so that I can understand its relevance and follow its prerequisites.                                  | FR-PATH-01, FR-PATH-02, FR-PATH-03                                 |
| US-PATH-02    | Saved and revised paths             | As a student, I want to preview, accept, revisit, and request revisions to a path, so that I control the recommendations I adopt.                                                    | FR-PATH-04, FR-PATH-05, FR-PATH-06                                 |
| US-PATH-03    | Path deletion                       | As a student, I want to delete a saved path without losing course achievements, so that I can reorganise my plans safely.                                                            | FR-PATH-07                                                         |
| US-PATH-04    | Administrative path moderation      | As an administrator, I want to inspect and archive paths with a recorded reason, so that I can moderate them without silently replacing student choices.                             | FR-PATH-08                                                         |
| US-DEMO-01    | Demonstration evidence              | As a project evaluator, I want to examine working examples and clearly identified demonstration content, so that I can assess the prototype and understand the evidence it provides. | FR-DEMO-01, FR-DEMO-02                                             |
| US-SEC-01     | Record protection                   | As an account holder, I want to keep private records and sensitive actions protected, so that unauthorised users cannot access or change my learning information.                    | NFR-SEC-01, NFR-SEC-02, NFR-SEC-03, NFR-SEC-04, NFR-SEC-05         |
| US-UX-01      | Accessible learning navigation      | As a student using a keyboard or screen reader, I want to use accessible course and path navigation, so that I can use the learning workflows independently.                         | NFR-UX-01, NFR-UX-02                                               |
| US-PERF-01    | Authoring status and recovery       | As a professor, I want to see processing status and preserve drafts after a failure, so that I can recover my authoring work.                                                        | NFR-PERF-03, NFR-MAINT-03                                          |
| US-MAINT-01   | Maintainable project rules          | As a project maintainer, I want to use shared rules, traceable versions, and repeatable checks, so that changes preserve the agreed behaviour.                                       | NFR-MAINT-01, NFR-MAINT-02                                         |
| US-PERF-02    | Responsive learning workflows       | As a student, I want to use responsive pages and receive clear feedback when recommendations are delayed, so that I know whether to wait or retry.                                   | NFR-PERF-01, NFR-PERF-02                                           |
| US-PERF-03    | AI spending control                 | As a project owner, I want to track and limit AI spending, so that testing and the demonstration stay within the agreed allocation.                                                  | NFR-PERF-04                                                        |

## Functional requirements and acceptance criteria

### Accounts and permissions

#### FR-AUTH-01: Registration

The system **SHALL** accept registration with the required information and a requested student or professor role. Registration **MUST NOT** grant approved-user access or an administrator role by itself.

Verify the full registration journey from valid signup through email confirmation. In Phase 1, confirming the signup email provisions the linked profile and pending application. Check the stored application and requested role after confirmation, and verify the applicant can view that status after password sign-in. Record signup submission, email delivery, and application creation as distinct observations. See the [identity workflow](SYSTEM_DESIGN.md#identity-verification-and-recovery).

**Acceptance Criteria:**

- GIVEN a visitor with valid required information, WHEN registration succeeds, THEN an application SHALL exist for the requested role and remain subject to administrator approval.
- GIVEN an invalid submission or a public request for an administrator role, WHEN it is submitted, THEN no privileged account SHALL be created and the validation error SHALL be explained.

#### FR-AUTH-02: Application decisions

Administrators **SHALL** be able to approve or reject student and professor applications. Applicants **SHALL** be able to view their application status.

**Acceptance Criteria:**

- GIVEN a pending application, WHEN an administrator approves or rejects it, THEN the applicant SHALL see the resulting status and SHALL receive only the access permitted by that status.
- GIVEN a pending applicant, WHEN they request an approved-user function, THEN access SHALL be denied while their application status remains accessible.

#### FR-AUTH-03: Administrator provisioning

Administrator roles **MUST** be provisioned through trusted setup or an authorised administrator. Role assignments **MUST NOT** depend on user-editable profile fields.

**Acceptance Criteria:**

- GIVEN an ordinary account, WHEN it changes profile information or submits an unauthorised role-change request, THEN its permissions MUST remain unchanged.
- GIVEN an authorised administrator role assignment, WHEN it succeeds, THEN the assigned access and the administrative action MUST be recorded.

#### FR-AUTH-04: Sign-in and account status

The system **SHALL** allow all three roles to sign in with registered credentials and enforce their current approval and account status.

**Acceptance Criteria:**

- GIVEN valid credentials for an approved account, WHEN the user signs in, THEN they SHALL be able to access their authorised functions.
- GIVEN invalid credentials, WHEN sign-in is attempted, THEN sign-in SHALL fail.
- GIVEN a pending, rejected, or suspended account, WHEN it requests approved-user functions, THEN those functions SHALL remain unavailable.

#### FR-AUTH-05: Password recovery and changes

Students, professors, and administrators **SHALL** be able to recover forgotten passwords and change their passwords through a validated account process.

**Acceptance Criteria:**

- GIVEN a valid recovery flow, WHEN a new password is accepted, THEN the new password SHALL permit sign-in and the old password SHALL NOT permit sign-in.
- GIVEN an invalid or expired recovery authorisation, WHEN a password change is attempted, THEN the password SHALL remain unchanged.

#### FR-AUTH-06: Sign-out

The system **SHALL** allow users to sign out of their current device.

**Acceptance Criteria:**

- GIVEN an authenticated session, WHEN the user signs out, THEN subsequent protected operations from that session SHALL require authentication again.

#### FR-ROLE-01: Administrator management

Administrators **SHALL** be able to manage applications, accounts, roles, courses, and course drafts. Path administration **MUST** follow FR-PATH-08.

**Acceptance Criteria:**

- GIVEN an authorised administrator, WHEN they perform a permitted management action, THEN the intended record SHALL change and unrelated student results SHALL remain preserved.
- GIVEN a student or professor, WHEN they attempt an administrator-only action, THEN the action SHALL be denied and the protected record SHALL remain unchanged.

#### FR-ROLE-02: Professor ownership

Professors **SHALL** be able to manage their own courses, drafts, and assessments and view authorised student progress in those courses.

**Acceptance Criteria:**

- GIVEN a professor's course, WHEN that professor uses an allowed authoring or assessment action, THEN it SHALL succeed under the publication rules.
- GIVEN another professor's course without authorisation, WHEN they attempt the same action, THEN it SHALL be denied.

#### FR-ROLE-03: Student ownership

Students **SHALL** be able to manage their own bookmarks, enrollments, assessment attempts, progress, and accepted paths within the rules below.

**Acceptance Criteria:**

- GIVEN a student's learning record, WHEN its owner performs an allowed action, THEN the action SHALL succeed.
- GIVEN a student's learning record, WHEN another student attempts to read or change the private record, THEN access SHALL be denied.

#### FR-ROLE-04: Profile management

Each role **SHALL** be able to update its own permitted profile information without changing its own authorisation fields.

**Acceptance Criteria:**

- GIVEN an authenticated user, WHEN they save valid profile changes, THEN the changes SHALL persist and approval status and permissions SHALL remain unchanged.

### Personalisation and diagnostics

#### FR-PROFILE-01: Interests and self-reported skills

Students **SHALL** be able to add and edit interests and self-reported skills. Interests describe what they want to explore.

**Acceptance Criteria:**

- GIVEN a student profile, WHEN its owner adds or edits an interest or claimed skill, THEN the saved profile and later recommendation context SHALL reflect the change.
- GIVEN an interest without suitable catalogue coverage, WHEN a recommendation is requested, THEN the system SHALL identify the gap without inventing available courses.

#### FR-PROFILE-02: Evidence and interpretation

The system **SHALL** distinguish claimed skills, assessed topic readiness, and course performance. It **MUST** identify missing evidence as unknown and exclude official university grades from personalisation.

**Acceptance Criteria:**

- GIVEN a claimed skill without assessment evidence, WHEN the profile or recommendation explains that skill, THEN it SHALL identify the claim separately and SHALL NOT present it as an assessed result.
- GIVEN missing topic results, WHEN a recommendation is produced, THEN the missing evidence SHALL be identified rather than scored as a failed assessment.

#### FR-DIAG-01: Mandatory baseline diagnostic

Students **MUST** complete the baseline diagnostic before the system generates a personalised path. All completed diagnostic scores **SHALL** permit recommendations. Course enrollment and study **MUST** remain available before diagnostic completion.

**Acceptance Criteria:**

- GIVEN no completed diagnostic, WHEN a student requests a personalised path, THEN generation MUST be refused with a direction to the diagnostic, while course enrollment and study MUST remain available.
- GIVEN a completed, graded diagnostic with any score, WHEN the student requests a path, THEN the diagnostic requirement MUST be satisfied; lower results MUST be usable to inform foundation courses and support needs.

#### FR-DIAG-02: Shared diagnostic content

The baseline **SHALL** use a shared, professor-reviewed question set covering relevant foundations, with questions mapped to topics or skills. Its results **MUST** remain separate from course-completion assessments.

**Acceptance Criteria:**

- GIVEN a published diagnostic, WHEN a student completes it, THEN the system SHALL store backend-calculated topic results derived from its reviewed questions.
- GIVEN diagnostic completion alone, WHEN a course's completion conditions are checked, THEN the diagnostic SHALL NOT replace the course's required assessment.

#### FR-DIAG-03: Diagnostic retakes

Students **SHALL** be able to retake the diagnostic. The system **MUST** preserve previous attempts and use the latest completed results for new recommendations without rewriting accepted paths or earned achievements.

**Acceptance Criteria:**

- GIVEN an earlier completed diagnostic and a later completed retake, WHEN a new recommendation is requested, THEN it SHALL use the later completed results and both attempts SHALL remain stored.
- GIVEN an unfinished retake, WHEN recommendation context is prepared, THEN it SHALL use the latest completed attempt; existing accepted paths, course results, and badges SHALL remain preserved.

### Course authoring and imports

#### FR-COURSE-01: Courses and incomplete drafts

Professors **SHALL** be able to create and edit their own courses, save incomplete drafts, and delete unpublished drafts.

**Acceptance Criteria:**

- GIVEN an incomplete draft without an assessment, WHEN its professor saves and reopens it, THEN the entered content SHALL be preserved without publishing the course.
- GIVEN an unpublished draft, WHEN its professor deletes it, THEN it SHALL be removed without deleting unrelated courses or student results.

#### FR-COURSE-02: Course formats

Each course **SHALL** use a video-based format or a blog-like text format with navigable lessons or pages.

**Acceptance Criteria:**

- GIVEN a published text course, WHEN a student opens it, THEN its lessons or pages SHALL be readable and navigable in their defined order.
- GIVEN a published video course, WHEN a student opens it, THEN its video lessons and manually authored assessments SHALL be accessible under the same enrollment rules.

#### FR-COURSE-03: Supported document imports

Professors **SHALL** be able to import text-readable PDFs, scanned PDFs through OCR, DOCX documents, and PPTX presentations into text-course drafts.

**Acceptance Criteria:**

- GIVEN a supported, valid file within the agreed import limits, WHEN its professor imports it, THEN a processing result SHALL be available for course drafting and review.
- GIVEN an unsupported, invalid, or over-limit file, WHEN it is submitted, THEN processing SHALL be rejected with a clear reason and existing drafts SHALL remain unchanged.

#### FR-COURSE-04: Extraction, OCR, and source references

Document processing **SHALL** extract usable text, apply OCR where needed, preserve source material and available page or slide references, and report extraction failures or unreadable portions.

**Acceptance Criteria:**

- GIVEN representative text-readable, scanned, and mixed-content PDFs, WHEN they are processed, THEN usable content and page references SHALL be available for review and extraction problems SHALL be identified.
- GIVEN an imported teaching file in a text-course draft, WHEN its professor opens **Upload and extract text**, THEN the professor SHALL be able to inspect the private original and review the extraction on one scrolling page grouped by source location. The professor SHALL be able to correct extracted text and supply missing text or figure explanations at their source locations in a partially readable file.

#### FR-COURSE-05: AI-assisted course drafting

The system **SHALL** let the owning professor inspect and correct the worker's extraction before selecting **Generate draft**. That action opens a dialog where the professor explicitly confirms the material. The worker **SHALL** use the confirmed, validated material and source references to generate editable course details, text lessons and assessment questions together in one paid request, subject to the spending gate. The professor **SHALL** review lessons and assessment answer keys separately before explicit publication. [Approved Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8) · [Extraction review and confirmation](https://github.com/noelorph/eCSkwela/issues/14)

**Acceptance Criteria:**

- GIVEN a text-course draft with a saved lesson or assessment, WHEN its professor opens the extraction review, THEN **Generate draft** SHALL be disabled for the first release. The backend SHALL enforce the same restriction.
- GIVEN usable extraction in a text-course draft without lessons or assessments, WHEN its professor selects **Generate draft**, THEN the dialog SHALL identify the source and any unresolved locations. **Cancel** SHALL return to the review with pending corrections intact. **Confirm and generate** SHALL save those corrections and confirm the resulting revision before generation can start.
- GIVEN an extraction awaiting confirmation or a confirmation invalidated by a correction, WHEN a generation request reaches the backend without a current confirmation, THEN it SHALL be refused before a paid call.
- GIVEN current confirmed source content, WHEN generation succeeds, THEN one paid request SHALL produce validated course details, lessons and assessment questions in the same editable draft for separate review.
- GIVEN invalid or stale generated content or a generation failure, WHEN the result is handled, THEN the system SHALL preserve previously saved work and SHALL NOT publish the result.
- GIVEN an owned text-course draft, WHEN the professor asks a free-text question or follow-up, THEN the assistant SHALL use that draft's authorised context. Reopening the draft SHALL restore its scoped conversation while the professor's access remains current.
- GIVEN a targeted proposal for a lesson or question, WHEN the professor inspects it, THEN the assistant SHALL show the affected passage and proposed wording. **Dismiss** SHALL leave the draft unchanged. **Apply** SHALL update only the proposed target after the backend checks current access, ownership, draft revision and the proposed change. A stale proposal SHALL preserve newer work. Applied edits SHALL follow the review invalidation rules.

#### FR-COURSE-06: Publication

Professors **SHALL** review and publish their own courses without administrator publication approval. Publication **MUST** require the course review and at least one reviewed assessment.

**Acceptance Criteria:**

- GIVEN a reviewed course with at least one reviewed assessment and complete published policies, WHEN its professor publishes it, THEN students SHALL be able to access it through the catalogue without a separate administrator approval step.
- GIVEN missing course review, assessment review, or required assessment policies, WHEN publication is attempted, THEN the course SHALL remain unpublished and the missing conditions SHALL be identified.

#### FR-COURSE-07: Revisions and moderation

The system **MUST** preserve the course and assessment versions associated with existing results. Relevant lesson changes **SHALL** require renewed assessment review before publication. Published-course changes and administrative moderation **MUST NOT** erase student history.

**Acceptance Criteria:**

- GIVEN results associated with an earlier course version, WHEN a revision is published or the course is archived, THEN those results and completion records MUST remain associated with their applicable versions.
- GIVEN reviewed assessments followed by relevant lesson changes, WHEN the revision is submitted for publication, THEN renewed assessment review MUST be required.
- GIVEN an administrator unpublishes or archives a course, WHEN its catalogue and saved-path entries are viewed, THEN its availability MUST be clear, the reason MUST be recorded, and learning history MUST remain preserved.

### Assessments

#### FR-ASSESS-01: Question formats and grading

Professors **SHALL** be able to manually author and edit assessments using multiple-choice and true/false questions with reviewed answer keys and topic associations. The backend **MUST** calculate diagnostic and course results using the applicable reviewed keys and published rules.

**Acceptance Criteria:**

- GIVEN a professor's assessment draft, WHEN the professor saves or edits questions, answer keys, and topic associations, THEN those changes SHALL persist for review.
- GIVEN a reviewed assessment containing both supported question types, WHEN answers are submitted, THEN the backend SHALL calculate the expected result and topic outcomes.
- GIVEN a client-supplied score or completion claim, WHEN it differs from the backend calculation, THEN it SHALL NOT replace the authoritative result.

#### FR-ASSESS-02: Text-course assessment generation

The combined text-course generation in FR-COURSE-05 **SHALL** return editable assessment questions with answers, explanations, topic associations, and valid references to the draft lessons. The owning professor **SHALL** review the questions and answer keys separately from the lesson review before publication.

**Acceptance Criteria:**

- GIVEN a generated text-course draft, WHEN its professor opens the assessment review, THEN its professor SHALL be able to inspect and edit the draft questions, answers, explanations, topic associations, and lesson references before confirming that review.
- GIVEN prior assessment review, WHEN the professor changes a relevant lesson or assessment field, THEN the affected assessment review SHALL be invalidated and SHALL be required again for publication.
- GIVEN an unreviewed generated assessment, WHEN course publication is attempted, THEN that assessment SHALL NOT satisfy the publication condition.

#### FR-ASSESS-03: Video-course assessments

Professors **SHALL** author video-course assessments manually. AI assessment generation **MUST** be unavailable for video courses.

**Acceptance Criteria:**

- GIVEN a video course, WHEN its professor creates an assessment manually, THEN it SHALL be available for review and use for publication.
- GIVEN a video course, WHEN AI assessment generation is requested through the interface or a direct endpoint request, THEN the request SHALL be refused without creating an assessment.

#### FR-ASSESS-04: Published assessment policies

Professors **SHALL** define passing scores, attempt rules, and required assessments before publication. Student attempts **MUST** follow the applicable published policy.

**Acceptance Criteria:**

- GIVEN a course with a defined passing score and attempt rule, WHEN a student submits answers, THEN the result and available further attempts SHALL match that policy.
- GIVEN an assessment with missing required policies, WHEN publication is attempted, THEN publication SHALL be refused until those policies are supplied.

### Enrollment, progress, and rewards

#### FR-LEARN-01: Immediate enrollment and study

Approved students **SHALL** be able to enroll immediately without a separate enrollment approval. Unmet prerequisites **MUST NOT** block enrollment, study, or assessment attempts, and **SHALL** be identified as conditions remaining for completion.

**Acceptance Criteria:**

- GIVEN an approved student and an available course with unmet prerequisites, WHEN the student enrolls, THEN enrollment SHALL succeed immediately, lessons and permitted assessment attempts SHALL be accessible, and the remaining prerequisites SHALL be shown.

#### FR-LEARN-02: Course bookmarks

Students **SHALL** be able to save and remove course bookmarks independently of enrollment.

**Acceptance Criteria:**

- GIVEN an unenrolled student, WHEN they bookmark a course, THEN the course SHALL appear in their saved courses without creating an enrollment; removing the bookmark SHALL NOT remove an existing enrollment.

#### FR-LEARN-03: Student progress views

Students **SHALL** have a dashboard overview and a dedicated course-progress view using consistent underlying records. Shared courses **MUST** use the same student progress across saved paths.

**Acceptance Criteria:**

- GIVEN recorded lesson or assessment progress, WHEN the student opens their dashboard, dedicated progress view, or another path containing the course, THEN the views SHALL reflect the same course record.
- GIVEN a new session, WHEN the student returns to their course, THEN saved progress SHALL remain available.

#### FR-LEARN-04: Professor progress views

Professors **SHALL** be able to view enrolled students' progress in their own courses without receiving access to unrelated private learning records.

**Acceptance Criteria:**

- GIVEN a professor's course with enrolled students, WHEN the professor opens its progress view, THEN the relevant students' progress SHALL be available.
- GIVEN unrelated courses or private learning records, WHEN the professor requests them without authorisation, THEN access SHALL be denied.

#### FR-LEARN-05: Verified course completion

The backend **MUST** mark a course complete only after its required lesson conditions, assessment passing conditions, and prerequisite course completions are satisfied. Assessment results earned earlier **MUST** remain stored.

**Acceptance Criteria:**

- GIVEN a passed assessment with an unmet prerequisite, WHEN completion is requested, THEN the course MUST remain incomplete, the outstanding requirement MUST be identified, and the assessment result MUST remain stored.
- GIVEN all published completion conditions are satisfied, WHEN completion is checked, THEN the system MUST allow the course to be marked complete using the stored evidence.

#### FR-LEARN-06: Completion badges

Verified course completion **SHALL** issue one eCSkwela completion badge per student per course. The badge **SHALL** identify the course and completion date and remain available across saved paths and path deletion.

**Acceptance Criteria:**

- GIVEN verified course completion, WHEN badge issuance succeeds, THEN one badge SHALL identify that student, course, and completion date.
- GIVEN repeated or simultaneous completion requests, another path containing the course, or deletion of a path, WHEN records are checked, THEN the same single badge and completion record SHALL remain.

### AI assistant and learning paths

#### FR-PATH-01: Explained personal recommendations

After diagnostic completion, students **SHALL** be able to request a specialisation path using their interests, claimed skills, diagnostic results, course performance, and completed courses. The explanation **MUST** identify the evidence, readiness gaps, and reasons for the proposed sequence.

**Acceptance Criteria:**

- GIVEN a completed diagnostic and available profile and course evidence, WHEN a recommendation is generated, THEN its explanation SHALL identify the relevant interests, distinguish claims from assessed results, and explain foundation or support courses.
- GIVEN low results in a topic, WHEN an otherwise supported specialisation is considered, THEN those results SHALL guide readiness and support needs rather than automatically excluding that specialisation permanently.
- GIVEN a displayed path revision, WHEN its student asks **Why this course?** or a free-text follow-up about that path, THEN the assistant SHALL ground its explanation in that revision and its authorised evidence. Reopening the owned path SHALL restore its scoped conversation for the student with current access. Student responses SHALL exclude protected assessment keys and other students' evidence. [Approved Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8)

#### FR-PATH-02: Catalogue grounding

Recommendations **MUST** use courses that exist in the published catalogue and explain gaps when suitable courses are unavailable. Archived or unavailable courses **MUST NOT** be presented as available new recommendations.

**Acceptance Criteria:**

- GIVEN a generated course reference that is unknown or unavailable, WHEN validation runs, THEN it MUST NOT be displayed or saved as an available recommended course.
- GIVEN insufficient published courses, WHEN a recommendation is requested, THEN the system MUST explain the catalogue gap without inventing accessible courses.

#### FR-PATH-03: Graph contract and prerequisites

Learning paths **MUST** follow one versioned JSON graph format. Validation **SHALL** check course references, unique nodes, prerequisite completeness and sequence, and circular dependencies, accounting for prerequisites the student has already completed.

**Acceptance Criteria:**

- GIVEN malformed data, duplicate nodes, unknown courses, unmet prerequisites missing from the proposed sequence, or a circular dependency, WHEN validation runs, THEN the invalid graph MUST be rejected.
- GIVEN a valid graph whose prerequisites are completed or appear earlier in its sequence, WHEN validation runs, THEN it MUST be able to proceed to student preview.

#### FR-PATH-04: Preview and acceptance

Students **SHALL** preview a validated recommendation and explicitly accept it before it becomes an approved saved path.

**Acceptance Criteria:**

- GIVEN a recommendation preview, WHEN the student has not accepted it, THEN it SHALL NOT appear as an approved saved path.
- GIVEN explicit acceptance of a valid recommendation, WHEN storage succeeds, THEN it SHALL appear in that student's saved paths.

#### FR-PATH-05: Persistent diagrams and course navigation

Approved paths **SHALL** persist across sessions and render as interactive diagrams with an equivalent course list. Course entries **SHALL** navigate to the referenced course, with prerequisite and availability status shown clearly.

**Acceptance Criteria:**

- GIVEN an approved saved path, WHEN its owner opens it in a later session, THEN the diagram and list SHALL show the stored course sequence and progress.
- GIVEN an available course with unmet prerequisites, WHEN its course entry is activated, THEN its lessons SHALL remain accessible and the outstanding completion conditions SHALL be visible.
- GIVEN a course that later becomes unavailable, WHEN its saved-path entry is opened, THEN the status SHALL be explained without deleting historical results.

#### FR-PATH-06: Requested revisions

Students **SHALL** be able to request revised recommendations. Profile changes, diagnostic retakes, and new results **MUST NOT** silently replace accepted paths. Replacement recommendations **MUST** receive student acceptance.

**Acceptance Criteria:**

- GIVEN an accepted path and changed student evidence or a request for a different focus, WHEN a new recommendation is produced, THEN it SHALL remain a validated preview until the student explicitly accepts the replacement. The earlier path SHALL remain unchanged until acceptance.
- GIVEN a conversation that surfaces a new preference, WHEN the student saves that preference or accepts a path preview, THEN each choice SHALL require its own explicit action.

#### FR-PATH-07: Path deletion

Students **SHALL** be able to delete their own saved paths without deleting course enrollments, progress, assessment history, completion records, or badges.

**Acceptance Criteria:**

- GIVEN a saved path containing a course with learning history, WHEN its owner deletes the path, THEN it SHALL be removed from their saved paths and the underlying learning records SHALL remain accessible.

#### FR-PATH-08: Administrative path moderation

Administrators **SHALL** be able to inspect and archive paths with a recorded reason. They **MUST NOT** silently edit or replace student-approved recommendations. Replacement recommendations **MUST** receive student acceptance.

**Acceptance Criteria:**

- GIVEN a saved path, WHEN an administrator archives it, THEN the action and reason SHALL be recorded, its status SHALL be visible to its owner, and course history SHALL remain preserved.
- GIVEN no student acceptance of a replacement, WHEN an administrator moderates a path, THEN a replacement SHALL NOT be represented as student-approved.

### Demonstration content

#### FR-DEMO-01: Coverage of all twelve specialisations

The demonstration catalogue **MUST** support at least one small, usable example path for every specialisation listed above, with actual sample lessons, reviewed assessments, and valid prerequisite relationships where applicable. Shared foundation courses **MAY** serve several paths.

**Acceptance Criteria:**

- GIVEN the twelve-area demonstration inventory, WHEN each example path is followed, THEN every referenced course MUST exist, its sample lessons and assessment MUST be accessible under the learning rules, and the graph MUST pass validation.
- GIVEN only a category label without usable course content, WHEN coverage is assessed, THEN that area MUST NOT be counted as having a working example path.

#### FR-DEMO-02: Sample content and evidence labels

Demonstration content and test accounts **MUST** be identified as such. Professor-role test actions **MUST NOT** be reported as independent faculty validation; feedback and usability results **MUST** describe activities actually performed.

**Acceptance Criteria:**

- GIVEN a project-team-operated professor account publishes a sample course, WHEN the demonstration and evaluation evidence are reviewed, THEN the account and content MUST be identified as samples and independent academic endorsement MUST NOT be claimed.
- GIVEN an evaluation activity that did not occur, WHEN results are reported, THEN that activity MUST be identified as unperformed rather than passed.

## Non-functional requirements and acceptance criteria

### Security

#### NFR-SEC-01: Authorisation across access boundaries

The system **MUST** enforce permissions in server operations, data access, and file access. Account status and role changes **MUST** affect the next protected operation.

**Verification Method:** Run role and ownership integration tests across protected endpoints, records, and files, including existing sessions after permission or account-status changes.

**Acceptance Criteria:**

- GIVEN users with different roles and ownership, WHEN protected interface, endpoint, record, and file operations are attempted, THEN actions permitted by the functional requirements MUST succeed and unauthorised actions MUST be denied.
- GIVEN a suspended account or removed permission, WHEN its existing session attempts the next protected operation, THEN the current restriction MUST be enforced.

#### NFR-SEC-02: Identity and credential protection

The system **MUST** use verified identities, protected credentials, secure connections, and private file access. Administrator operations **MUST** require MFA. Secrets **MUST NOT** appear in public clients or ordinary logs.

**Verification Method:** Test identity verification, account recovery, and administrator MFA; inspect transport, credential storage, client payloads, file access, and logs.

**Acceptance Criteria:**

- GIVEN an unverified identity or an administrator without completed MFA, WHEN the relevant protected access is requested, THEN access MUST be refused until the required checks succeed.
- GIVEN authentication, recovery, and file-access flows, WHEN their traffic, storage, client payloads, and logs are inspected, THEN they MUST use the agreed secure channels and MUST NOT expose plaintext passwords, private keys, or unauthorised files.

#### NFR-SEC-03: Untrusted input and AI permissions

Uploads and displayed content **MUST** be validated and sanitised. Document contents **MUST** be treated as untrusted AI input. AI workflows **MUST NOT** grant roles, publish courses, override authoritative grades, or issue badges.

**Verification Method:** Test uploads and rendered content containing executable markup or instructions to change permissions and scores; attempt the protected actions directly.

**Acceptance Criteria:**

- GIVEN a file or generated content containing disallowed executable markup or instructions to change permissions or scores, WHEN it is processed and displayed, THEN it MUST NOT execute those actions or bypass the normal authorisation and review rules.

#### NFR-SEC-04: Minimum disclosure

AI requests **MUST** contain only information necessary for the task. Private student records, assessment keys, credentials, and tokens **MUST** remain restricted to authorised use and **MUST NOT** appear in unrelated responses or ordinary logs.

**Verification Method:** Inspect student-facing payloads, AI request context, and logs; test access to assessment keys from unauthorised accounts.

**Acceptance Criteria:**

- GIVEN a student-facing assessment or recommendation request, WHEN its outgoing context, response, and logs are inspected, THEN unnecessary personal information and protected answer keys or secrets MUST be absent.
- GIVEN a professor reviewing an assessment key, WHEN another unauthorised account requests the same information, THEN it MUST NOT retrieve that key.

#### NFR-SEC-05: Administrative audit records

The system **MUST** record sensitive administrative actions, including application decisions, role changes, course moderation, and path archiving, without unnecessary personal content. Moderation and archiving **MUST** retain their reasons.

**Verification Method:** Inspect audit records for administrative actions and test unauthorised attempts to modify protected history.

**Acceptance Criteria:**

- GIVEN an administrative action, WHEN it succeeds, THEN an audit record MUST identify the actor, action, affected record, and time, with the reason where required.
- GIVEN an ordinary user, WHEN they attempt to change protected audit history, THEN the change MUST be denied.

### Performance and budget

#### NFR-PERF-01: Core interaction targets

In the documented reference environment and workload, core pages **SHALL** become usable within three seconds for at least 95% of measured visits, and ordinary reads and writes **SHALL** complete within one second at the 95th percentile.

**Verification Method:** Measure core page and ordinary-operation timings in the documented reference environment; calculate percentiles and record failures.

**Acceptance Criteria:**

- GIVEN the agreed reference hardware, network, workload, and measurement method, WHEN core page visits and ordinary operations are measured, THEN both thresholds SHALL be met and failures SHALL be included in the report.
- GIVEN missing test conditions or measurements, WHEN readiness is reported, THEN these targets SHALL remain unverified rather than reported as achieved.

#### NFR-PERF-02: Recommendation latency and timeout

Recommendation requests **SHALL** be acknowledged within one second and target a validated result within thirty seconds at the 95th percentile. A request reaching sixty seconds without a result **MUST** receive clear failure or retry handling.

**Verification Method:** Measure live recommendation acknowledgement and validated-result timings; test controlled delays and timeouts and report their outcomes.

**Acceptance Criteria:**

- GIVEN the documented recommendation workload, WHEN latency is measured, THEN acknowledgement and result timings SHALL meet their targets, with failures and timeouts reported alongside them.
- GIVEN no usable result after sixty seconds, WHEN the timeout is reached, THEN the student SHALL see a failure or retry state, invalid paths SHALL NOT be saved as approved, and existing paths SHALL remain available.

#### NFR-PERF-03: Long-running authoring jobs

OCR, conversion, and longer course-generation jobs **SHALL** expose processing, success, or failure status and use documented input limits and timeout bounds. These bounds **MUST** be specified separately from recommendation timing.

**Verification Method:** Test representative imports and authoring jobs with valid, invalid, and over-limit inputs, including processing failures and timeouts.

**Acceptance Criteria:**

- GIVEN an accepted import or authoring job, WHEN it is inspected during and after processing, THEN its status SHALL be available and it SHALL either produce a reviewable draft or reach a bounded failure state.
- GIVEN an input beyond a declared limit, WHEN it is submitted, THEN it SHALL be rejected with its limit explained and existing drafts SHALL NOT be lost.

#### NFR-PERF-04: OpenAI spending constraint

OpenAI testing and demonstration usage **MUST** remain within the $5 total allocation through usage tracking, bounded requests and retries, and spending controls with a safety margin. A portion of the allocation **SHALL** remain reserved for the demonstration.

**Verification Method:** Inspect configured spending controls and usage records, test budget refusal, and compare recorded OpenAI spend with the allocation.

**Acceptance Criteria:**

- GIVEN the configured model costs, usage record, and reserved budget, WHEN a proposed request would exceed the remaining permitted allocation, THEN the application MUST refuse further paid work and explain the budget state while saved records remain available.
- GIVEN the completed testing and demonstration period, WHEN its recorded OpenAI spend is checked, THEN it MUST be at most $5 and any replayed examples MUST be identified as such.

### Usability and accessibility

#### NFR-UX-01: Accessible core workflows

The system **SHALL** target WCAG 2.2 Level AA across complete core workflows, including keyboard access, visible focus, labelled controls, understandable errors, sufficient contrast, and applicable instructional-media accessibility. Every path diagram **MUST** have an equivalent course list.

**Verification Method:** Use automated accessibility checks and manual keyboard and screen-reader evaluation of complete workflows, including the equivalent course list.

**Acceptance Criteria:**

- GIVEN the implemented core workflows, WHEN they are checked against applicable Level A and AA criteria using automated and manual methods, THEN the checks SHALL pass; untested criteria SHALL remain identified as unverified.
- GIVEN keyboard or screen-reader navigation, WHEN the student uses the path list, THEN they SHALL be able to identify courses, prerequisite status, and progress and open available course content without relying on the diagram or colour alone.
- GIVEN an action result that can be shown temporarily, WHEN it appears, THEN the system SHALL announce it without moving focus, allow keyboard dismissal, and clear it after its display interval. The interval SHALL pause while the pointer or keyboard focus is inside the notification.
- GIVEN a submission with invalid fields or a workflow that requires recovery, WHEN any temporary notification disappears, THEN field guidance and required recovery controls SHALL remain available in context.

#### NFR-UX-02: Mobile use and task completion

Core screens **SHALL** support mobile layouts. In the planned usability evaluation, at least eight of ten participants **SHALL** independently find a recommendation, open its next course, and locate their progress.

**Verification Method:** Inspect the agreed mobile layouts and observe the defined tasks with ten actual usability participants.

**Acceptance Criteria:**

- GIVEN the agreed mobile test layouts, WHEN core workflows are used, THEN required information and controls SHALL remain usable without hover-only interaction.
- GIVEN an action result on a mobile screen or inside a modal, WHEN a temporary notification appears, THEN its message and dismiss button SHALL remain usable without shifting the underlying layout.
- GIVEN ten actual usability participants and the defined tasks, WHEN outcomes are recorded, THEN at least eight participants SHALL complete the tasks without assistance. If participants or results are unavailable, the target SHALL remain unverified.

### Maintainability and code readability

#### NFR-MAINT-01: Shared rules and versioned records

The implementation **MUST** use readable modules, keep business rules consistent across callers, use versioned learning-path contracts and traceable course and assessment versions, track data changes, and document a reproducible setup.

**Verification Method:** Review module responsibilities and shared rule owners, compare behaviour across callers, inspect version records, and reproduce the documented setup.

**Acceptance Criteria:**

- GIVEN the core modules, WHEN a maintainer reviews them, THEN module and function names MUST identify their responsibilities and the authorisation, grading, completion, and graph-validation rule owners MUST be identifiable.
- GIVEN the same grading, completion, or graph-validation input through different supported callers, WHEN it is processed, THEN the same authoritative rules MUST apply.
- GIVEN stored paths and assessment results, WHEN their versions and setup are inspected, THEN the applicable contracts and course versions MUST be identifiable and the documented setup MUST support reproduction of the demonstration environment.

#### NFR-MAINT-02: Verification of critical behaviour

The completed prototype **MUST** pass the relevant static checks, build checks, and tests for the chosen stack. Tests **SHALL** cover authorisation, grading, prerequisites, graph validation, imports, and duplicate-completion protection.

**Verification Method:** Run the chosen stack's static checks, build checks, and critical-behaviour tests; review known defects against the completion criteria.

**Acceptance Criteria:**

- GIVEN the completed implementation and representative valid and invalid cases, WHEN its required checks run, THEN they MUST pass and include the critical behaviours listed above.
- GIVEN a known critical defect in authorisation, scoring, or record preservation, WHEN completion is assessed, THEN the affected requirement MUST NOT be marked passed.

#### NFR-MAINT-03: Failure recovery and record preservation

Failed processing **MUST** preserve saved drafts and learning records and offer understandable recovery. Retries, revisions, diagnostic retakes, path deletion, and moderation **MUST** preserve the history required by the functional rules and prevent duplicate completion rewards.

**Verification Method:** Test processing failures and retries and compare drafts, learning history, and badges before and after the specified revisions, retakes, deletions, and moderation.

**Acceptance Criteria:**

- GIVEN a saved draft, WHEN extraction or AI generation fails and is retried, THEN the saved content MUST remain available and unreviewed replacements MUST NOT be silently published.
- GIVEN learning history and a badge, WHEN applicable retries, revisions, retakes, path deletion, or moderation occur, THEN the historical records MUST remain and completion rewards MUST NOT be duplicated.

No production availability, backup-frequency, RPO, RTO, or scaling guarantee has been agreed. Recovery expectations here concern the specified failure and data-preservation cases.

## Acceptance evidence

Technical acceptance requires recorded results for the functional and non-functional criteria above. Each AI workflow needs successful live integration evidence within the budget; routine tests and rehearsals may reuse clearly identified examples. The demonstration must cover the administrator, professor, and student journeys and the twelve example paths.

Faculty feedback applies to the lessons, questions, and recommendations actually reviewed. A professor attending the demonstration does not validate the entire catalogue. Student usability findings require actual participants and recorded tasks. Activities that have not occurred remain unverified, and unmet targets remain visible in the completion assessment.

## Approved prototype specifications

The following technical decisions are approved. Their owners retain the detailed definitions; approval does not prove implementation, live pricing, or acceptance success.

| Area | Approved definition and owner |
| --- | --- |
| Architecture, stack, and AI model | Component boundaries are in [ARCHITECTURE.md](../ARCHITECTURE.md); selected technologies, initial model, and environment arrangement are in [TECH_STACK.md](TECH_STACK.md). |
| Registration and access | Minimum [registration fields](DATA_MODEL.md#registration-fields) and the [identity, session, and MFA workflows](SYSTEM_DESIGN.md#identity-verification-and-recovery) are approved. Operational delivery/recovery items are tracked in OPEN_ITEMS.md. |
| Imports, OCR, and media | [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#import-limits-and-extraction-review) defines approved import/content limits, English OCR, unreadable-content handling, and extraction confirmation; its private-video section defines media delivery. |
| Paths and evidence | The [version-1 graph/evidence contract](SYSTEM_DESIGN.md#learning-path-graph-contract-version-1) and [canonical stored representation](DATA_MODEL.md#approved-saved-path-storage) are approved. |
| Archived access and retention | [DATA_MODEL.md](DATA_MODEL.md#course-availability-and-moderation) defines archived/unpublished access and [prototype preservation](DATA_MODEL.md#deletion-and-retention-during-the-prototype). Post-evaluation retention remains deferred under [OI-032](../OPEN_ITEMS.md#oi-032). |
| OpenAI spending | The shared $5 allocation and [phase ceilings, request/retry limits, reservations, and reconciliation](SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) are approved. Enforcement and live evidence are pending work, not undecided controls. |

## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. The register separates early readiness/rubric and participation arrangements from feature-specific publication, implementation, and measurement dependencies. The functional requirements and acceptance criteria above remain authoritative.

## Out of scope

- Production deployment, operational service guarantees, and scalability engineering for this release.
- Official university grades, student-information-system integration, academic credits, or changes to official enrollment.
- Comprehensive professional curricula for all twelve specialisations.
- Proven reductions in course shifting or verified employment outcomes.
- Real-time labour-market analysis.
- Custom model training or fine-tuning.
- Automatic academic approval, publication, or authoritative grading by the LLM.
- AI-generated video-course assessments, essay grading, executable coding assessments, or examination proctoring.
- Legacy DOC and PPT imports.
- Manual node-and-edge editing of learning paths.
- Completion certificates; the reward is an eCSkwela badge.
