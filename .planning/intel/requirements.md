# Requirements and product context

Mode: new. Source FR/NFR IDs are retained in the REQ identifier; all original acceptance criteria and verification methods are preserved. Supplemental product-context entries preserve goals, scope, roles, user stories, evidence duties, and exclusions without inventing acceptance criteria. No requirement is marked implemented or passed. Quoted source blocks are data; relative links inside them resolve from their stated source document.

These excerpts record the November 17 ingestion. For current scope, dates, and acceptance criteria, use the owning documents. [Goals](../../GOALS.md) · [Requirements](../../docs/REQUIREMENTS.md)

## REQ-goals-project-purpose

- source: GOALS.md#project-purpose
- description:

DATA_221d5cd6_START
~~~text
eCSkwela helps computer science students explore specialisations through supplementary courses and explained learning-path recommendations. It connects students' interests and assessed topic readiness to courses they can study, complete, and track in the system.

Learning performance comes from eCSkwela diagnostics and course assessments. Self-reported skills remain distinguishable from assessment evidence. Demonstrated skills mean topic readiness supported by those results; practical programming proficiency is not established by multiple-choice and true/false answers alone.

The detailed user stories, functional requirements, quality requirements, and pass/fail criteria are in [REQUIREMENTS.md](docs/REQUIREMENTS.md).
~~~
DATA_221d5cd6_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Project purpose

## REQ-goals-desired-outcomes

- source: GOALS.md#desired-outcomes
- description:

DATA_eca54b3c_START
~~~text
- Students understand why a specialisation and course sequence fit their interests and current readiness.
- Students can identify foundation topics and support needs from their results, including when evidence is missing.
- Recommendations lead to actual published courses with understandable prerequisites and progress records.
- Students control which recommendations they accept and retain their course achievements when their plans change.
- Professors can provide reviewed supplementary material and assessments, including material adapted from official-subject lessons.
- Administrators can manage access and moderate content without erasing learning history or silently replacing student choices.
- The project provides evidence about software correctness, recommendation relevance and sequencing, usability, and the faculty feedback actually obtained.
~~~
DATA_eca54b3c_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Desired outcomes

## REQ-goals-success-conditions

- source: GOALS.md#success-conditions
- description:

DATA_35fffaa4_START
~~~text
| Outcome | Evidence of success |
| --- | --- |
| Explained recommendations | Recommendations identify relevant interests, distinguish claimed skills from assessed evidence, explain support needs, and justify the course sequence. |
| Coverage of twelve areas | Every supported specialisation has at least one small, working example path with usable sample lessons and assessments. Shared foundation courses can support several paths. |
| Valid course paths | Recommended course references exist in the published catalogue, prerequisite checks pass, and circular or otherwise invalid graphs are rejected. Catalogue gaps are explained. |
| Student control | Accepted paths persist, revisions require student acceptance, and deletion preserves course history and badges. |
| Consistent completion | Diagnostic results, course results, prerequisite completions, and badges follow the agreed rules and remain consistent across views and saved paths. |
| Usable role workflows | Administrators, professors, and students can complete their authorised journeys, while unauthorised actions fail. |
| Quality targets | Acceptance results cover all four quality areas in REQUIREMENTS.md and identify unmet or unverified targets. |
| Honest evaluation | Faculty findings identify the examples actually reviewed. Student usability findings identify actual participants and tasks. Missing activities are reported as incomplete. |
| Delivery constraints | A reproducible prototype is prepared for the November 26, 2026 demonstration, with total OpenAI testing and demonstration spend within $5. |

### Meaning of completion

Technical completion means the prototype satisfies the applicable acceptance criteria, including supported imports and all twelve example paths, and has no known critical defect blocking authorisation, scoring, data preservation, or the agreed journeys.

Demonstration readiness means the role workflows and prepared content are reproducible and the capabilities and limitations can be explained. Test accounts and sample material are clearly identified.

Educational evaluation is complete only for activities supported by collected evidence. Faculty attendance alone does not validate the whole catalogue, and test accounts do not replace real student usability participants. An unmet acceptance target or an unperformed evaluation activity cannot be counted as passed.
~~~
DATA_35fffaa4_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Success conditions

## REQ-goals-scope

- source: GOALS.md#scope
- description:

DATA_ea45a47e_START
~~~text
The prototype serves computer science students at one university through student, professor, and administrator roles. It covers these specialisations:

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

Student learning includes a mandatory shared baseline diagnostic before recommendations, optional diagnostic retakes, immediate course enrollment, saved courses, assessments, progress views, accepted learning paths, and course completion badges. Unmet prerequisites hold course completion while enrollment and study remain available.

Professor authoring includes video courses and navigable text lessons, editable drafts, reviewed assessments, and professor publication. Text-course imports cover text-readable PDF, scanned PDF through OCR, DOCX, and PPTX. Video-course assessments are authored manually.

The project team prepares original demonstration lessons and questions. Course and diagnostic content needs review; professor-role test actions establish functional behaviour. A real professor will attend the final demonstration, with the extent of academic feedback recorded from the review that actually takes place.
~~~
DATA_ea45a47e_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Scope

## REQ-goals-non-goals

- source: GOALS.md#non-goals
- description:

DATA_cb986c1b_START
~~~text
- Production deployment, operational service guarantees, and scalability engineering for this release.
- Official university grade processing, student-information-system integration, academic credit awards, or changes to official enrollment.
- Comprehensive professional curricula for all twelve areas.
- Proof of reduced course shifting, employment outcomes, or practical proficiency beyond the evidence collected by the prototype.
- Real-time labour-market analysis or custom model training and fine-tuning.
- Autonomous academic approval, course publication, or authoritative grading by an LLM.
- AI-generated assessments for video courses, essay grading, executable coding assessments, or examination proctoring.
- Legacy DOC and PPT imports or manual graph node-and-edge editing.
- Completion certificates. The agreed reward is an eCSkwela badge.
~~~
DATA_cb986c1b_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Non-goals

## REQ-goals-technical-and-operational-constraints

- source: GOALS.md#technical-and-operational-constraints
- description:

DATA_51325bc3_START
~~~text
- The demonstration target is November 26, 2026.
- OpenAI testing and demonstration usage has a $5 total allocation, including a portion reserved for the demonstration.
- OpenAI is the agreed AI provider. The prototype architecture, stack, initial model, extraction/OCR and diagram tools, and local-application/worker with hosted-services arrangement are approved in [ARCHITECTURE.md](ARCHITECTURE.md) and [TECH_STACK.md](docs/TECH_STACK.md).
- Approved workflow contracts and limits belong in [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md); records, archived-course access, and prototype retention belong in [DATA_MODEL.md](docs/DATA_MODEL.md). Their approved status does not establish implementation or verification.
- Spending controls are approved in [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement); enforcement and live cost evidence remain tracked in [OPEN_ITEMS.md](OPEN_ITEMS.md). Additional paid services require a project-owner decision before costs are incurred.
- Courses provide supplementary learning, including lessons adapted from official university subjects, and award no university academic credits.
- Learning performance uses internal diagnostic and course results, excluding official university grades.
- Course publication depends on professor review and a reviewed assessment. Administrators retain moderation responsibility without a separate publication-approval step.
- Deployment and production-scale capacity commitments are deferred.
~~~
DATA_51325bc3_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Technical and operational constraints

## REQ-goals-security-reliability-and-recovery-expectations

- source: GOALS.md#security-reliability-and-recovery-expectations
- description:

DATA_82b3aaae_START
~~~text
Access to profiles, course drafts, assessment keys, student results, files, and administrative actions follows role and ownership boundaries. Administrator access requires MFA. Credentials and private content remain protected, and AI workflows receive only the information necessary for their task.

Grades, prerequisite fulfilment, completion, and badges depend on authoritative application rules. AI output cannot grant access, publish material, change those records, or bypass review. Administrative actions remain traceable.

Saved drafts and learning records remain available after the specified processing failures and retries. Course revisions preserve the versions associated with existing results. Diagnostic retakes, path deletion, and moderation preserve required history, and repeated completion requests retain one badge per student per course.

Long-running processing has understandable status and recoverable failure states. Demonstration readiness includes reproducible sample data and recovery preparation. No production uptime, backup-frequency, RPO, or RTO guarantee has been agreed.
~~~
DATA_82b3aaae_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Security, reliability, and recovery expectations

## REQ-goals-open-items

- source: GOALS.md#open-items
- description:

DATA_68ea130e_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. Readiness/evaluation decisions and faculty/student arrangements need early attention; each item gates its own milestone rather than all development. Approved prototype retention is defined in [DATA_MODEL.md](docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype); post-evaluation retention remains deferred under [OI-032](OPEN_ITEMS.md#oi-032).
~~~
DATA_68ea130e_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Open items

## REQ-product-scope-and-constraints

- source: docs/REQUIREMENTS.md#scope-and-constraints
- description:

DATA_8c585c21_START
~~~text
eCSkwela is an AI-assisted learning-path recommendation system for computer science students at one university. Students use their interests, diagnostic results, and course performance to explore suitable specialisations and study available supplementary courses.

Courses may use lessons from official university subjects, but eCSkwela awards supplementary course completion badges and no university academic credits. Learning performance comes from eCSkwela, excluding official university grades. In this prototype, demonstrated skills mean topic readiness evidenced by diagnostics and assessments; these results do not establish practical programming proficiency.

- The users are students, professors, and administrators.
- The demonstration target is November 26, 2026.
- The total OpenAI API testing and demonstration budget is $5.
- OpenAI is the agreed AI provider. The architecture, technology stack, initial model, and application/hosted-service arrangement are approved in [ARCHITECTURE.md](../ARCHITECTURE.md) and [TECH_STACK.md](TECH_STACK.md). Implementation and acceptance evidence are separate from those decisions.
- The project team prepares original demonstration lessons and diagnostic questions. Professor-role test accounts support functional testing. Actual faculty review is recorded separately.
- A real professor will attend the final demonstration. Early arrangements for review coverage and actual student usability participation are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md); findings must state the activities actually performed.
- Production deployment is deferred. Scalability is not a separate quality requirement for this release.
~~~
DATA_8c585c21_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Scope and constraints

## REQ-product-supported-specialisations

- source: docs/REQUIREMENTS.md#supported-specialisations
- description:

DATA_c83aa9ca_START
~~~text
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
~~~
DATA_c83aa9ca_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Supported specialisations

## REQ-product-terms-and-verification

- source: docs/REQUIREMENTS.md#terms-and-verification
- description:

DATA_602f7c8b_START
~~~text
- An approved account has administrator approval to use its assigned role. Email verification and application approval are separate checks.
- A reviewed course or assessment has completed the professor-role review workflow. A test account completing that workflow does not establish independent academic validation.
- A completed diagnostic has submitted the required answers and received a backend-calculated result. There is no diagnostic passing threshold for receiving a recommendation.
- A published course has passed its publication checks and is available through the catalogue. A saved path can retain references to courses that later become unavailable, with their status shown clearly.
- A completed course satisfies its published lesson, assessment, and prerequisite requirements.
- SHALL and MUST state requirements. Every functional and non-functional requirement below has a stable identifier and acceptance criteria. Each criterion passes only when all of its THEN conditions hold. A criterion without the necessary test data or participants remains unverified.
~~~
DATA_602f7c8b_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Terms and verification

## REQ-product-user-roles

- source: docs/REQUIREMENTS.md#user-roles
- description:

DATA_60c655f9_START
~~~text
| Role ID | Role Name | Description & Permissions |
| --- | --- | --- |
| UR-01 | Administrator | Administrators **SHALL** be able to manage applications, accounts, roles, courses, and course drafts. Path administration **MUST** follow FR-PATH-08. |
| UR-02 | Professor | Professors **SHALL** be able to manage their own courses, drafts, and assessments and view authorised student progress in those courses. |
| UR-03 | Student | Students **SHALL** be able to manage their own bookmarks, enrollments, assessment attempts, progress, and accepted paths within the rules below. |
~~~
DATA_60c655f9_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: User roles

## REQ-product-user-stories

- source: docs/REQUIREMENTS.md#user-stories
- description:

DATA_058dc65e_START
~~~text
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
~~~
DATA_058dc65e_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: User stories

## REQ-FR-AUTH-01

- source: docs/REQUIREMENTS.md#fr-auth-01-registration
- description:

DATA_c37c6113_START
~~~text
The system **SHALL** accept registration with the required information and a requested student or professor role. Registration **MUST NOT** grant approved-user access or an administrator role by itself.
~~~
DATA_c37c6113_END
- acceptance:

DATA_3a4eba41_START
~~~text
- GIVEN a visitor with valid required information, WHEN registration succeeds, THEN an application SHALL exist for the requested role and remain subject to administrator approval.
- GIVEN an invalid submission or a public request for an administrator role, WHEN it is submitted, THEN no privileged account SHALL be created and the validation error SHALL be explained.
~~~
DATA_3a4eba41_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-01: Registration

## REQ-FR-AUTH-02

- source: docs/REQUIREMENTS.md#fr-auth-02-application-decisions
- description:

DATA_eb1c5f16_START
~~~text
Administrators **SHALL** be able to approve or reject student and professor applications. Applicants **SHALL** be able to view their application status.
~~~
DATA_eb1c5f16_END
- acceptance:

DATA_43634ead_START
~~~text
- GIVEN a pending application, WHEN an administrator approves or rejects it, THEN the applicant SHALL see the resulting status and SHALL receive only the access permitted by that status.
- GIVEN a pending applicant, WHEN they request an approved-user function, THEN access SHALL be denied while their application status remains accessible.
~~~
DATA_43634ead_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-02: Application decisions

## REQ-FR-AUTH-03

- source: docs/REQUIREMENTS.md#fr-auth-03-administrator-provisioning
- description:

DATA_4cd161e3_START
~~~text
Administrator roles **MUST** be provisioned through trusted setup or an authorised administrator. Role assignments **MUST NOT** depend on user-editable profile fields.
~~~
DATA_4cd161e3_END
- acceptance:

DATA_ba94d31d_START
~~~text
- GIVEN an ordinary account, WHEN it changes profile information or submits an unauthorised role-change request, THEN its permissions MUST remain unchanged.
- GIVEN an authorised administrator role assignment, WHEN it succeeds, THEN the assigned access and the administrative action MUST be recorded.
~~~
DATA_ba94d31d_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-03: Administrator provisioning

## REQ-FR-AUTH-04

- source: docs/REQUIREMENTS.md#fr-auth-04-sign-in-and-account-status
- description:

DATA_3e9e80dc_START
~~~text
The system **SHALL** allow all three roles to sign in with registered credentials and enforce their current approval and account status.
~~~
DATA_3e9e80dc_END
- acceptance:

DATA_7c293d5a_START
~~~text
- GIVEN valid credentials for an approved account, WHEN the user signs in, THEN they SHALL be able to access their authorised functions.
- GIVEN invalid credentials, WHEN sign-in is attempted, THEN sign-in SHALL fail.
- GIVEN a pending, rejected, or suspended account, WHEN it requests approved-user functions, THEN those functions SHALL remain unavailable.
~~~
DATA_7c293d5a_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-04: Sign-in and account status

## REQ-FR-AUTH-05

- source: docs/REQUIREMENTS.md#fr-auth-05-password-recovery-and-changes
- description:

DATA_05ed9fea_START
~~~text
Students, professors, and administrators **SHALL** be able to recover forgotten passwords and change their passwords through a validated account process.
~~~
DATA_05ed9fea_END
- acceptance:

DATA_cca0dd61_START
~~~text
- GIVEN a valid recovery flow, WHEN a new password is accepted, THEN the new password SHALL permit sign-in and the old password SHALL NOT permit sign-in.
- GIVEN an invalid or expired recovery authorisation, WHEN a password change is attempted, THEN the password SHALL remain unchanged.
~~~
DATA_cca0dd61_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-05: Password recovery and changes

## REQ-FR-AUTH-06

- source: docs/REQUIREMENTS.md#fr-auth-06-sign-out
- description:

DATA_b0282775_START
~~~text
The system **SHALL** allow users to sign out of their current device.
~~~
DATA_b0282775_END
- acceptance:

DATA_a0ea8be1_START
~~~text
- GIVEN an authenticated session, WHEN the user signs out, THEN subsequent protected operations from that session SHALL require authentication again.
~~~
DATA_a0ea8be1_END
- scope: Functional requirements and acceptance criteria; FR-AUTH-06: Sign-out

## REQ-FR-ROLE-01

- source: docs/REQUIREMENTS.md#fr-role-01-administrator-management
- description:

DATA_9259c009_START
~~~text
Administrators **SHALL** be able to manage applications, accounts, roles, courses, and course drafts. Path administration **MUST** follow FR-PATH-08.
~~~
DATA_9259c009_END
- acceptance:

DATA_85578393_START
~~~text
- GIVEN an authorised administrator, WHEN they perform a permitted management action, THEN the intended record SHALL change and unrelated student results SHALL remain preserved.
- GIVEN a student or professor, WHEN they attempt an administrator-only action, THEN the action SHALL be denied and the protected record SHALL remain unchanged.
~~~
DATA_85578393_END
- scope: Functional requirements and acceptance criteria; FR-ROLE-01: Administrator management

## REQ-FR-ROLE-02

- source: docs/REQUIREMENTS.md#fr-role-02-professor-ownership
- description:

DATA_5c865497_START
~~~text
Professors **SHALL** be able to manage their own courses, drafts, and assessments and view authorised student progress in those courses.
~~~
DATA_5c865497_END
- acceptance:

DATA_5bddb67c_START
~~~text
- GIVEN a professor's course, WHEN that professor uses an allowed authoring or assessment action, THEN it SHALL succeed under the publication rules.
- GIVEN another professor's course without authorisation, WHEN they attempt the same action, THEN it SHALL be denied.
~~~
DATA_5bddb67c_END
- scope: Functional requirements and acceptance criteria; FR-ROLE-02: Professor ownership

## REQ-FR-ROLE-03

- source: docs/REQUIREMENTS.md#fr-role-03-student-ownership
- description:

DATA_5a078e08_START
~~~text
Students **SHALL** be able to manage their own bookmarks, enrollments, assessment attempts, progress, and accepted paths within the rules below.
~~~
DATA_5a078e08_END
- acceptance:

DATA_f7cd8942_START
~~~text
- GIVEN a student's learning record, WHEN its owner performs an allowed action, THEN the action SHALL succeed.
- GIVEN a student's learning record, WHEN another student attempts to read or change the private record, THEN access SHALL be denied.
~~~
DATA_f7cd8942_END
- scope: Functional requirements and acceptance criteria; FR-ROLE-03: Student ownership

## REQ-FR-ROLE-04

- source: docs/REQUIREMENTS.md#fr-role-04-profile-management
- description:

DATA_96d2b939_START
~~~text
Each role **SHALL** be able to update its own permitted profile information without changing its own authorisation fields.
~~~
DATA_96d2b939_END
- acceptance:

DATA_f5046e19_START
~~~text
- GIVEN an authenticated user, WHEN they save valid profile changes, THEN the changes SHALL persist and approval status and permissions SHALL remain unchanged.
~~~
DATA_f5046e19_END
- scope: Functional requirements and acceptance criteria; FR-ROLE-04: Profile management

## REQ-FR-PROFILE-01

- source: docs/REQUIREMENTS.md#fr-profile-01-interests-and-self-reported-skills
- description:

DATA_bff1626e_START
~~~text
Students **SHALL** be able to add and edit interests and self-reported skills. Interests describe what they want to explore.
~~~
DATA_bff1626e_END
- acceptance:

DATA_3fee2938_START
~~~text
- GIVEN a student profile, WHEN its owner adds or edits an interest or claimed skill, THEN the saved profile and later recommendation context SHALL reflect the change.
- GIVEN an interest without suitable catalogue coverage, WHEN a recommendation is requested, THEN the system SHALL identify the gap without inventing available courses.
~~~
DATA_3fee2938_END
- scope: Functional requirements and acceptance criteria; FR-PROFILE-01: Interests and self-reported skills

## REQ-FR-PROFILE-02

- source: docs/REQUIREMENTS.md#fr-profile-02-evidence-and-interpretation
- description:

DATA_4467da02_START
~~~text
The system **SHALL** distinguish claimed skills, assessed topic readiness, and course performance. It **MUST** identify missing evidence as unknown and exclude official university grades from personalisation.
~~~
DATA_4467da02_END
- acceptance:

DATA_af98c6f0_START
~~~text
- GIVEN a claimed skill without assessment evidence, WHEN the profile or recommendation explains that skill, THEN it SHALL identify the claim separately and SHALL NOT present it as an assessed result.
- GIVEN missing topic results, WHEN a recommendation is produced, THEN the missing evidence SHALL be identified rather than scored as a failed assessment.
~~~
DATA_af98c6f0_END
- scope: Functional requirements and acceptance criteria; FR-PROFILE-02: Evidence and interpretation

## REQ-FR-DIAG-01

- source: docs/REQUIREMENTS.md#fr-diag-01-mandatory-baseline-diagnostic
- description:

DATA_d6a76709_START
~~~text
Students **MUST** complete the baseline diagnostic before the system generates a personalised path. All completed diagnostic scores **SHALL** permit recommendations. Course enrollment and study **MUST** remain available before diagnostic completion.
~~~
DATA_d6a76709_END
- acceptance:

DATA_0d398ae0_START
~~~text
- GIVEN no completed diagnostic, WHEN a student requests a personalised path, THEN generation MUST be refused with a direction to the diagnostic, while course enrollment and study MUST remain available.
- GIVEN a completed, graded diagnostic with any score, WHEN the student requests a path, THEN the diagnostic requirement MUST be satisfied; lower results MUST be usable to inform foundation courses and support needs.
~~~
DATA_0d398ae0_END
- scope: Functional requirements and acceptance criteria; FR-DIAG-01: Mandatory baseline diagnostic

## REQ-FR-DIAG-02

- source: docs/REQUIREMENTS.md#fr-diag-02-shared-diagnostic-content
- description:

DATA_66baaace_START
~~~text
The baseline **SHALL** use a shared, professor-reviewed question set covering relevant foundations, with questions mapped to topics or skills. Its results **MUST** remain separate from course-completion assessments.
~~~
DATA_66baaace_END
- acceptance:

DATA_ea9631f9_START
~~~text
- GIVEN a published diagnostic, WHEN a student completes it, THEN the system SHALL store backend-calculated topic results derived from its reviewed questions.
- GIVEN diagnostic completion alone, WHEN a course's completion conditions are checked, THEN the diagnostic SHALL NOT replace the course's required assessment.
~~~
DATA_ea9631f9_END
- scope: Functional requirements and acceptance criteria; FR-DIAG-02: Shared diagnostic content

## REQ-FR-DIAG-03

- source: docs/REQUIREMENTS.md#fr-diag-03-diagnostic-retakes
- description:

DATA_8b544d11_START
~~~text
Students **SHALL** be able to retake the diagnostic. The system **MUST** preserve previous attempts and use the latest completed results for new recommendations without rewriting accepted paths or earned achievements.
~~~
DATA_8b544d11_END
- acceptance:

DATA_7ee92d20_START
~~~text
- GIVEN an earlier completed diagnostic and a later completed retake, WHEN a new recommendation is requested, THEN it SHALL use the later completed results and both attempts SHALL remain stored.
- GIVEN an unfinished retake, WHEN recommendation context is prepared, THEN it SHALL use the latest completed attempt; existing accepted paths, course results, and badges SHALL remain preserved.
~~~
DATA_7ee92d20_END
- scope: Functional requirements and acceptance criteria; FR-DIAG-03: Diagnostic retakes

## REQ-FR-COURSE-01

- source: docs/REQUIREMENTS.md#fr-course-01-courses-and-incomplete-drafts
- description:

DATA_1e0a23e0_START
~~~text
Professors **SHALL** be able to create and edit their own courses, save incomplete drafts, and delete unpublished drafts.
~~~
DATA_1e0a23e0_END
- acceptance:

DATA_a361609f_START
~~~text
- GIVEN an incomplete draft without an assessment, WHEN its professor saves and reopens it, THEN the entered content SHALL be preserved without publishing the course.
- GIVEN an unpublished draft, WHEN its professor deletes it, THEN it SHALL be removed without deleting unrelated courses or student results.
~~~
DATA_a361609f_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-01: Courses and incomplete drafts

## REQ-FR-COURSE-02

- source: docs/REQUIREMENTS.md#fr-course-02-course-formats
- description:

DATA_17d444dc_START
~~~text
Each course **SHALL** use a video-based format or a blog-like text format with navigable lessons or pages.
~~~
DATA_17d444dc_END
- acceptance:

DATA_ad830df9_START
~~~text
- GIVEN a published text course, WHEN a student opens it, THEN its lessons or pages SHALL be readable and navigable in their defined order.
- GIVEN a published video course, WHEN a student opens it, THEN its video lessons and manually authored assessments SHALL be accessible under the same enrollment rules.
~~~
DATA_ad830df9_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-02: Course formats

## REQ-FR-COURSE-03

- source: docs/REQUIREMENTS.md#fr-course-03-supported-document-imports
- description:

DATA_578e4aac_START
~~~text
Professors **SHALL** be able to import text-readable PDFs, scanned PDFs through OCR, DOCX documents, and PPTX presentations into text-course drafts.
~~~
DATA_578e4aac_END
- acceptance:

DATA_12d06dd1_START
~~~text
- GIVEN a supported, valid file within the agreed import limits, WHEN its professor imports it, THEN a processing result SHALL be available for course drafting and review.
- GIVEN an unsupported, invalid, or over-limit file, WHEN it is submitted, THEN processing SHALL be rejected with a clear reason and existing drafts SHALL remain unchanged.
~~~
DATA_12d06dd1_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-03: Supported document imports

## REQ-FR-COURSE-04

- source: docs/REQUIREMENTS.md#fr-course-04-extraction-ocr-and-source-references
- description:

DATA_95c4011e_START
~~~text
Document processing **SHALL** extract usable text, apply OCR where needed, preserve source material and available page or slide references, and report extraction failures or unreadable portions.
~~~
DATA_95c4011e_END
- acceptance:

DATA_a5aca078_START
~~~text
- GIVEN representative text-readable, scanned, and mixed-content PDFs, WHEN they are processed, THEN usable content and page references SHALL be available for review and extraction problems SHALL be identified.
- GIVEN a course draft derived from an imported document, WHEN its professor reviews it, THEN the professor SHALL be able to inspect the original material and available source references and make corrections.
~~~
DATA_a5aca078_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-04: Extraction, OCR, and source references

## REQ-FR-COURSE-05

- source: docs/REQUIREMENTS.md#fr-course-05-ai-assisted-course-drafting
- description:

DATA_f019c1ca_START
~~~text
The system **SHALL** validate structured source content, generate an editable text-course draft grounded in that content, and require professor review before assessment generation and publication.
~~~
DATA_f019c1ca_END
- acceptance:

DATA_459f4bca_START
~~~text
- GIVEN successfully processed source content, WHEN course generation succeeds, THEN the validated result SHALL remain an editable draft available to its professor for review.
- GIVEN invalid generated content or a generation failure, WHEN the result is handled, THEN it SHALL NOT be published and previously saved content SHALL remain available.
~~~
DATA_459f4bca_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-05: AI-assisted course drafting

## REQ-FR-COURSE-06

- source: docs/REQUIREMENTS.md#fr-course-06-publication
- description:

DATA_6fe3e3ee_START
~~~text
Professors **SHALL** review and publish their own courses without administrator publication approval. Publication **MUST** require the course review and at least one reviewed assessment.
~~~
DATA_6fe3e3ee_END
- acceptance:

DATA_5c2844f7_START
~~~text
- GIVEN a reviewed course with at least one reviewed assessment and complete published policies, WHEN its professor publishes it, THEN students SHALL be able to access it through the catalogue without a separate administrator approval step.
- GIVEN missing course review, assessment review, or required assessment policies, WHEN publication is attempted, THEN the course SHALL remain unpublished and the missing conditions SHALL be identified.
~~~
DATA_5c2844f7_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-06: Publication

## REQ-FR-COURSE-07

- source: docs/REQUIREMENTS.md#fr-course-07-revisions-and-moderation
- description:

DATA_88bd6ac5_START
~~~text
The system **MUST** preserve the course and assessment versions associated with existing results. Relevant lesson changes **SHALL** require renewed assessment review before publication. Published-course changes and administrative moderation **MUST NOT** erase student history.
~~~
DATA_88bd6ac5_END
- acceptance:

DATA_045c6d1c_START
~~~text
- GIVEN results associated with an earlier course version, WHEN a revision is published or the course is archived, THEN those results and completion records MUST remain associated with their applicable versions.
- GIVEN reviewed assessments followed by relevant lesson changes, WHEN the revision is submitted for publication, THEN renewed assessment review MUST be required.
- GIVEN an administrator unpublishes or archives a course, WHEN its catalogue and saved-path entries are viewed, THEN its availability MUST be clear, the reason MUST be recorded, and learning history MUST remain preserved.
~~~
DATA_045c6d1c_END
- scope: Functional requirements and acceptance criteria; FR-COURSE-07: Revisions and moderation

## REQ-FR-ASSESS-01

- source: docs/REQUIREMENTS.md#fr-assess-01-question-formats-and-grading
- description:

DATA_ba5218b1_START
~~~text
Professors **SHALL** be able to manually author and edit assessments using multiple-choice and true/false questions with reviewed answer keys and topic associations. The backend **MUST** calculate diagnostic and course results using the applicable reviewed keys and published rules.
~~~
DATA_ba5218b1_END
- acceptance:

DATA_aa75a04f_START
~~~text
- GIVEN a professor's assessment draft, WHEN the professor saves or edits questions, answer keys, and topic associations, THEN those changes SHALL persist for review.
- GIVEN a reviewed assessment containing both supported question types, WHEN answers are submitted, THEN the backend SHALL calculate the expected result and topic outcomes.
- GIVEN a client-supplied score or completion claim, WHEN it differs from the backend calculation, THEN it SHALL NOT replace the authoritative result.
~~~
DATA_aa75a04f_END
- scope: Functional requirements and acceptance criteria; FR-ASSESS-01: Question formats and grading

## REQ-FR-ASSESS-02

- source: docs/REQUIREMENTS.md#fr-assess-02-text-course-assessment-generation
- description:

DATA_2da05994_START
~~~text
The system **SHALL** allow assessment drafting from a reviewed text-course version. Generated questions **MUST** include answers, explanations, and lesson references for professor review before publication.
~~~
DATA_2da05994_END
- acceptance:

DATA_a558af92_START
~~~text
- GIVEN a reviewed text-course version, WHEN assessment generation succeeds, THEN its professor SHALL be able to inspect and edit the draft questions, answers, explanations, and lesson references before confirming review.
- GIVEN a text-course version awaiting lesson review, WHEN assessment generation is requested, THEN the request SHALL be refused until the professor reviews the lessons.
- GIVEN an unreviewed generated assessment, WHEN course publication is attempted, THEN that assessment SHALL NOT satisfy the publication condition.
~~~
DATA_a558af92_END
- scope: Functional requirements and acceptance criteria; FR-ASSESS-02: Text-course assessment generation

## REQ-FR-ASSESS-03

- source: docs/REQUIREMENTS.md#fr-assess-03-video-course-assessments
- description:

DATA_32687b6a_START
~~~text
Professors **SHALL** author video-course assessments manually. AI assessment generation **MUST** be unavailable for video courses.
~~~
DATA_32687b6a_END
- acceptance:

DATA_6638b811_START
~~~text
- GIVEN a video course, WHEN its professor creates an assessment manually, THEN it SHALL be available for review and use for publication.
- GIVEN a video course, WHEN AI assessment generation is requested through the interface or a direct endpoint request, THEN the request SHALL be refused without creating an assessment.
~~~
DATA_6638b811_END
- scope: Functional requirements and acceptance criteria; FR-ASSESS-03: Video-course assessments

## REQ-FR-ASSESS-04

- source: docs/REQUIREMENTS.md#fr-assess-04-published-assessment-policies
- description:

DATA_9e68716c_START
~~~text
Professors **SHALL** define passing scores, attempt rules, and required assessments before publication. Student attempts **MUST** follow the applicable published policy.
~~~
DATA_9e68716c_END
- acceptance:

DATA_f1592c5a_START
~~~text
- GIVEN a course with a defined passing score and attempt rule, WHEN a student submits answers, THEN the result and available further attempts SHALL match that policy.
- GIVEN an assessment with missing required policies, WHEN publication is attempted, THEN publication SHALL be refused until those policies are supplied.
~~~
DATA_f1592c5a_END
- scope: Functional requirements and acceptance criteria; FR-ASSESS-04: Published assessment policies

## REQ-FR-LEARN-01

- source: docs/REQUIREMENTS.md#fr-learn-01-immediate-enrollment-and-study
- description:

DATA_acb63a78_START
~~~text
Approved students **SHALL** be able to enroll immediately without a separate enrollment approval. Unmet prerequisites **MUST NOT** block enrollment, study, or assessment attempts, and **SHALL** be identified as conditions remaining for completion.
~~~
DATA_acb63a78_END
- acceptance:

DATA_3e720fd6_START
~~~text
- GIVEN an approved student and an available course with unmet prerequisites, WHEN the student enrolls, THEN enrollment SHALL succeed immediately, lessons and permitted assessment attempts SHALL be accessible, and the remaining prerequisites SHALL be shown.
~~~
DATA_3e720fd6_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-01: Immediate enrollment and study

## REQ-FR-LEARN-02

- source: docs/REQUIREMENTS.md#fr-learn-02-course-bookmarks
- description:

DATA_3cba458d_START
~~~text
Students **SHALL** be able to save and remove course bookmarks independently of enrollment.
~~~
DATA_3cba458d_END
- acceptance:

DATA_f86d280f_START
~~~text
- GIVEN an unenrolled student, WHEN they bookmark a course, THEN the course SHALL appear in their saved courses without creating an enrollment; removing the bookmark SHALL NOT remove an existing enrollment.
~~~
DATA_f86d280f_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-02: Course bookmarks

## REQ-FR-LEARN-03

- source: docs/REQUIREMENTS.md#fr-learn-03-student-progress-views
- description:

DATA_70b00484_START
~~~text
Students **SHALL** have a dashboard overview and a dedicated course-progress view using consistent underlying records. Shared courses **MUST** use the same student progress across saved paths.
~~~
DATA_70b00484_END
- acceptance:

DATA_e5daa1a1_START
~~~text
- GIVEN recorded lesson or assessment progress, WHEN the student opens their dashboard, dedicated progress view, or another path containing the course, THEN the views SHALL reflect the same course record.
- GIVEN a new session, WHEN the student returns to their course, THEN saved progress SHALL remain available.
~~~
DATA_e5daa1a1_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-03: Student progress views

## REQ-FR-LEARN-04

- source: docs/REQUIREMENTS.md#fr-learn-04-professor-progress-views
- description:

DATA_52270bb9_START
~~~text
Professors **SHALL** be able to view enrolled students' progress in their own courses without receiving access to unrelated private learning records.
~~~
DATA_52270bb9_END
- acceptance:

DATA_1fecb3df_START
~~~text
- GIVEN a professor's course with enrolled students, WHEN the professor opens its progress view, THEN the relevant students' progress SHALL be available.
- GIVEN unrelated courses or private learning records, WHEN the professor requests them without authorisation, THEN access SHALL be denied.
~~~
DATA_1fecb3df_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-04: Professor progress views

## REQ-FR-LEARN-05

- source: docs/REQUIREMENTS.md#fr-learn-05-verified-course-completion
- description:

DATA_cab6b569_START
~~~text
The backend **MUST** mark a course complete only after its required lesson conditions, assessment passing conditions, and prerequisite course completions are satisfied. Assessment results earned earlier **MUST** remain stored.
~~~
DATA_cab6b569_END
- acceptance:

DATA_fe2658f9_START
~~~text
- GIVEN a passed assessment with an unmet prerequisite, WHEN completion is requested, THEN the course MUST remain incomplete, the outstanding requirement MUST be identified, and the assessment result MUST remain stored.
- GIVEN all published completion conditions are satisfied, WHEN completion is checked, THEN the system MUST allow the course to be marked complete using the stored evidence.
~~~
DATA_fe2658f9_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-05: Verified course completion

## REQ-FR-LEARN-06

- source: docs/REQUIREMENTS.md#fr-learn-06-completion-badges
- description:

DATA_40bdfb12_START
~~~text
Verified course completion **SHALL** issue one eCSkwela completion badge per student per course. The badge **SHALL** identify the course and completion date and remain available across saved paths and path deletion.
~~~
DATA_40bdfb12_END
- acceptance:

DATA_f1945b34_START
~~~text
- GIVEN verified course completion, WHEN badge issuance succeeds, THEN one badge SHALL identify that student, course, and completion date.
- GIVEN repeated or simultaneous completion requests, another path containing the course, or deletion of a path, WHEN records are checked, THEN the same single badge and completion record SHALL remain.
~~~
DATA_f1945b34_END
- scope: Functional requirements and acceptance criteria; FR-LEARN-06: Completion badges

## REQ-FR-PATH-01

- source: docs/REQUIREMENTS.md#fr-path-01-explained-personal-recommendations
- description:

DATA_a5fbf376_START
~~~text
After diagnostic completion, students **SHALL** be able to request a specialisation path using their interests, claimed skills, diagnostic results, course performance, and completed courses. The explanation **MUST** identify the evidence, readiness gaps, and reasons for the proposed sequence.
~~~
DATA_a5fbf376_END
- acceptance:

DATA_cf7f7880_START
~~~text
- GIVEN a completed diagnostic and available profile and course evidence, WHEN a recommendation is generated, THEN its explanation SHALL identify the relevant interests, distinguish claims from assessed results, and explain foundation or support courses.
- GIVEN low results in a topic, WHEN an otherwise supported specialisation is considered, THEN those results SHALL guide readiness and support needs rather than automatically excluding that specialisation permanently.
~~~
DATA_cf7f7880_END
- scope: Functional requirements and acceptance criteria; FR-PATH-01: Explained personal recommendations

## REQ-FR-PATH-02

- source: docs/REQUIREMENTS.md#fr-path-02-catalogue-grounding
- description:

DATA_5bd9b90b_START
~~~text
Recommendations **MUST** use courses that exist in the published catalogue and explain gaps when suitable courses are unavailable. Archived or unavailable courses **MUST NOT** be presented as available new recommendations.
~~~
DATA_5bd9b90b_END
- acceptance:

DATA_de5e0050_START
~~~text
- GIVEN a generated course reference that is unknown or unavailable, WHEN validation runs, THEN it MUST NOT be displayed or saved as an available recommended course.
- GIVEN insufficient published courses, WHEN a recommendation is requested, THEN the system MUST explain the catalogue gap without inventing accessible courses.
~~~
DATA_de5e0050_END
- scope: Functional requirements and acceptance criteria; FR-PATH-02: Catalogue grounding

## REQ-FR-PATH-03

- source: docs/REQUIREMENTS.md#fr-path-03-graph-contract-and-prerequisites
- description:

DATA_4cf22b0f_START
~~~text
Learning paths **MUST** follow one versioned JSON graph format. Validation **SHALL** check course references, unique nodes, prerequisite completeness and sequence, and circular dependencies, accounting for prerequisites the student has already completed.
~~~
DATA_4cf22b0f_END
- acceptance:

DATA_29c43c17_START
~~~text
- GIVEN malformed data, duplicate nodes, unknown courses, unmet prerequisites missing from the proposed sequence, or a circular dependency, WHEN validation runs, THEN the invalid graph MUST be rejected.
- GIVEN a valid graph whose prerequisites are completed or appear earlier in its sequence, WHEN validation runs, THEN it MUST be able to proceed to student preview.
~~~
DATA_29c43c17_END
- scope: Functional requirements and acceptance criteria; FR-PATH-03: Graph contract and prerequisites

## REQ-FR-PATH-04

- source: docs/REQUIREMENTS.md#fr-path-04-preview-and-acceptance
- description:

DATA_ae6eb51b_START
~~~text
Students **SHALL** preview a validated recommendation and explicitly accept it before it becomes an approved saved path.
~~~
DATA_ae6eb51b_END
- acceptance:

DATA_61bd4c42_START
~~~text
- GIVEN a recommendation preview, WHEN the student has not accepted it, THEN it SHALL NOT appear as an approved saved path.
- GIVEN explicit acceptance of a valid recommendation, WHEN storage succeeds, THEN it SHALL appear in that student's saved paths.
~~~
DATA_61bd4c42_END
- scope: Functional requirements and acceptance criteria; FR-PATH-04: Preview and acceptance

## REQ-FR-PATH-05

- source: docs/REQUIREMENTS.md#fr-path-05-persistent-diagrams-and-course-navigation
- description:

DATA_880bb2c8_START
~~~text
Approved paths **SHALL** persist across sessions and render as interactive diagrams with an equivalent course list. Course entries **SHALL** navigate to the referenced course, with prerequisite and availability status shown clearly.
~~~
DATA_880bb2c8_END
- acceptance:

DATA_8731ff41_START
~~~text
- GIVEN an approved saved path, WHEN its owner opens it in a later session, THEN the diagram and list SHALL show the stored course sequence and progress.
- GIVEN an available course with unmet prerequisites, WHEN its course entry is activated, THEN its lessons SHALL remain accessible and the outstanding completion conditions SHALL be visible.
- GIVEN a course that later becomes unavailable, WHEN its saved-path entry is opened, THEN the status SHALL be explained without deleting historical results.
~~~
DATA_8731ff41_END
- scope: Functional requirements and acceptance criteria; FR-PATH-05: Persistent diagrams and course navigation

## REQ-FR-PATH-06

- source: docs/REQUIREMENTS.md#fr-path-06-requested-revisions
- description:

DATA_761fd526_START
~~~text
Students **SHALL** be able to request revised recommendations. Profile changes, diagnostic retakes, and new results **MUST NOT** silently replace accepted paths. Replacement recommendations **MUST** receive student acceptance.
~~~
DATA_761fd526_END
- acceptance:

DATA_c387f039_START
~~~text
- GIVEN an accepted path and changed student evidence, WHEN a new recommendation is requested, THEN the earlier path SHALL remain unchanged until the student chooses and accepts a replacement.
~~~
DATA_c387f039_END
- scope: Functional requirements and acceptance criteria; FR-PATH-06: Requested revisions

## REQ-FR-PATH-07

- source: docs/REQUIREMENTS.md#fr-path-07-path-deletion
- description:

DATA_0f5e2226_START
~~~text
Students **SHALL** be able to delete their own saved paths without deleting course enrollments, progress, assessment history, completion records, or badges.
~~~
DATA_0f5e2226_END
- acceptance:

DATA_43e77156_START
~~~text
- GIVEN a saved path containing a course with learning history, WHEN its owner deletes the path, THEN it SHALL be removed from their saved paths and the underlying learning records SHALL remain accessible.
~~~
DATA_43e77156_END
- scope: Functional requirements and acceptance criteria; FR-PATH-07: Path deletion

## REQ-FR-PATH-08

- source: docs/REQUIREMENTS.md#fr-path-08-administrative-path-moderation
- description:

DATA_56397ed3_START
~~~text
Administrators **SHALL** be able to inspect and archive paths with a recorded reason. They **MUST NOT** silently edit or replace student-approved recommendations. Replacement recommendations **MUST** receive student acceptance.
~~~
DATA_56397ed3_END
- acceptance:

DATA_6926f8c7_START
~~~text
- GIVEN a saved path, WHEN an administrator archives it, THEN the action and reason SHALL be recorded, its status SHALL be visible to its owner, and course history SHALL remain preserved.
- GIVEN no student acceptance of a replacement, WHEN an administrator moderates a path, THEN a replacement SHALL NOT be represented as student-approved.
~~~
DATA_6926f8c7_END
- scope: Functional requirements and acceptance criteria; FR-PATH-08: Administrative path moderation

## REQ-FR-DEMO-01

- source: docs/REQUIREMENTS.md#fr-demo-01-coverage-of-all-twelve-specialisations
- description:

DATA_b5ff5d63_START
~~~text
The demonstration catalogue **MUST** support at least one small, usable example path for every specialisation listed above, with actual sample lessons, reviewed assessments, and valid prerequisite relationships where applicable. Shared foundation courses **MAY** serve several paths.
~~~
DATA_b5ff5d63_END
- acceptance:

DATA_9ae1f492_START
~~~text
- GIVEN the twelve-area demonstration inventory, WHEN each example path is followed, THEN every referenced course MUST exist, its sample lessons and assessment MUST be accessible under the learning rules, and the graph MUST pass validation.
- GIVEN only a category label without usable course content, WHEN coverage is assessed, THEN that area MUST NOT be counted as having a working example path.
~~~
DATA_9ae1f492_END
- scope: Functional requirements and acceptance criteria; FR-DEMO-01: Coverage of all twelve specialisations

## REQ-FR-DEMO-02

- source: docs/REQUIREMENTS.md#fr-demo-02-sample-content-and-evidence-labels
- description:

DATA_4c35d6b2_START
~~~text
Demonstration content and test accounts **MUST** be identified as such. Professor-role test actions **MUST NOT** be reported as independent faculty validation; feedback and usability results **MUST** describe activities actually performed.
~~~
DATA_4c35d6b2_END
- acceptance:

DATA_8ff5961f_START
~~~text
- GIVEN a project-team-operated professor account publishes a sample course, WHEN the demonstration and evaluation evidence are reviewed, THEN the account and content MUST be identified as samples and independent academic endorsement MUST NOT be claimed.
- GIVEN an evaluation activity that did not occur, WHEN results are reported, THEN that activity MUST be identified as unperformed rather than passed.
~~~
DATA_8ff5961f_END
- scope: Functional requirements and acceptance criteria; FR-DEMO-02: Sample content and evidence labels

## REQ-NFR-SEC-01

- source: docs/REQUIREMENTS.md#nfr-sec-01-authorisation-across-access-boundaries
- description:

DATA_19e14070_START
~~~text
The system **MUST** enforce permissions in server operations, data access, and file access. Account status and role changes **MUST** affect the next protected operation.

**Verification Method:** Run role and ownership integration tests across protected endpoints, records, and files, including existing sessions after permission or account-status changes.
~~~
DATA_19e14070_END
- acceptance:

DATA_29fb1b7f_START
~~~text
- GIVEN users with different roles and ownership, WHEN protected interface, endpoint, record, and file operations are attempted, THEN actions permitted by the functional requirements MUST succeed and unauthorised actions MUST be denied.
- GIVEN a suspended account or removed permission, WHEN its existing session attempts the next protected operation, THEN the current restriction MUST be enforced.
~~~
DATA_29fb1b7f_END
- scope: Non-functional requirements and acceptance criteria; NFR-SEC-01: Authorisation across access boundaries

## REQ-NFR-SEC-02

- source: docs/REQUIREMENTS.md#nfr-sec-02-identity-and-credential-protection
- description:

DATA_502f0b0d_START
~~~text
The system **MUST** use verified identities, protected credentials, secure connections, and private file access. Administrator operations **MUST** require MFA. Secrets **MUST NOT** appear in public clients or ordinary logs.

**Verification Method:** Test identity verification, account recovery, and administrator MFA; inspect transport, credential storage, client payloads, file access, and logs.
~~~
DATA_502f0b0d_END
- acceptance:

DATA_6ca1b759_START
~~~text
- GIVEN an unverified identity or an administrator without completed MFA, WHEN the relevant protected access is requested, THEN access MUST be refused until the required checks succeed.
- GIVEN authentication, recovery, and file-access flows, WHEN their traffic, storage, client payloads, and logs are inspected, THEN they MUST use the agreed secure channels and MUST NOT expose plaintext passwords, private keys, or unauthorised files.
~~~
DATA_6ca1b759_END
- scope: Non-functional requirements and acceptance criteria; NFR-SEC-02: Identity and credential protection

## REQ-NFR-SEC-03

- source: docs/REQUIREMENTS.md#nfr-sec-03-untrusted-input-and-ai-permissions
- description:

DATA_1627cae5_START
~~~text
Uploads and displayed content **MUST** be validated and sanitised. Document contents **MUST** be treated as untrusted AI input. AI workflows **MUST NOT** grant roles, publish courses, override authoritative grades, or issue badges.

**Verification Method:** Test uploads and rendered content containing executable markup or instructions to change permissions and scores; attempt the protected actions directly.
~~~
DATA_1627cae5_END
- acceptance:

DATA_82b9db98_START
~~~text
- GIVEN a file or generated content containing disallowed executable markup or instructions to change permissions or scores, WHEN it is processed and displayed, THEN it MUST NOT execute those actions or bypass the normal authorisation and review rules.
~~~
DATA_82b9db98_END
- scope: Non-functional requirements and acceptance criteria; NFR-SEC-03: Untrusted input and AI permissions

## REQ-NFR-SEC-04

- source: docs/REQUIREMENTS.md#nfr-sec-04-minimum-disclosure
- description:

DATA_449f9d46_START
~~~text
AI requests **MUST** contain only information necessary for the task. Private student records, assessment keys, credentials, and tokens **MUST** remain restricted to authorised use and **MUST NOT** appear in unrelated responses or ordinary logs.

**Verification Method:** Inspect student-facing payloads, AI request context, and logs; test access to assessment keys from unauthorised accounts.
~~~
DATA_449f9d46_END
- acceptance:

DATA_e437f03e_START
~~~text
- GIVEN a student-facing assessment or recommendation request, WHEN its outgoing context, response, and logs are inspected, THEN unnecessary personal information and protected answer keys or secrets MUST be absent.
- GIVEN a professor reviewing an assessment key, WHEN another unauthorised account requests the same information, THEN it MUST NOT retrieve that key.
~~~
DATA_e437f03e_END
- scope: Non-functional requirements and acceptance criteria; NFR-SEC-04: Minimum disclosure

## REQ-NFR-SEC-05

- source: docs/REQUIREMENTS.md#nfr-sec-05-administrative-audit-records
- description:

DATA_495986e6_START
~~~text
The system **MUST** record sensitive administrative actions, including application decisions, role changes, course moderation, and path archiving, without unnecessary personal content. Moderation and archiving **MUST** retain their reasons.

**Verification Method:** Inspect audit records for administrative actions and test unauthorised attempts to modify protected history.
~~~
DATA_495986e6_END
- acceptance:

DATA_21be1d7a_START
~~~text
- GIVEN an administrative action, WHEN it succeeds, THEN an audit record MUST identify the actor, action, affected record, and time, with the reason where required.
- GIVEN an ordinary user, WHEN they attempt to change protected audit history, THEN the change MUST be denied.
~~~
DATA_21be1d7a_END
- scope: Non-functional requirements and acceptance criteria; NFR-SEC-05: Administrative audit records

## REQ-NFR-PERF-01

- source: docs/REQUIREMENTS.md#nfr-perf-01-core-interaction-targets
- description:

DATA_eb5e6c72_START
~~~text
In the documented reference environment and workload, core pages **SHALL** become usable within three seconds for at least 95% of measured visits, and ordinary reads and writes **SHALL** complete within one second at the 95th percentile.

**Verification Method:** Measure core page and ordinary-operation timings in the documented reference environment; calculate percentiles and record failures.
~~~
DATA_eb5e6c72_END
- acceptance:

DATA_5e53bd04_START
~~~text
- GIVEN the agreed reference hardware, network, workload, and measurement method, WHEN core page visits and ordinary operations are measured, THEN both thresholds SHALL be met and failures SHALL be included in the report.
- GIVEN missing test conditions or measurements, WHEN readiness is reported, THEN these targets SHALL remain unverified rather than reported as achieved.
~~~
DATA_5e53bd04_END
- scope: Non-functional requirements and acceptance criteria; NFR-PERF-01: Core interaction targets

## REQ-NFR-PERF-02

- source: docs/REQUIREMENTS.md#nfr-perf-02-recommendation-latency-and-timeout
- description:

DATA_b014fbe4_START
~~~text
Recommendation requests **SHALL** be acknowledged within one second and target a validated result within thirty seconds at the 95th percentile. A request reaching sixty seconds without a result **MUST** receive clear failure or retry handling.

**Verification Method:** Measure live recommendation acknowledgement and validated-result timings; test controlled delays and timeouts and report their outcomes.
~~~
DATA_b014fbe4_END
- acceptance:

DATA_025b8d21_START
~~~text
- GIVEN the documented recommendation workload, WHEN latency is measured, THEN acknowledgement and result timings SHALL meet their targets, with failures and timeouts reported alongside them.
- GIVEN no usable result after sixty seconds, WHEN the timeout is reached, THEN the student SHALL see a failure or retry state, invalid paths SHALL NOT be saved as approved, and existing paths SHALL remain available.
~~~
DATA_025b8d21_END
- scope: Non-functional requirements and acceptance criteria; NFR-PERF-02: Recommendation latency and timeout

## REQ-NFR-PERF-03

- source: docs/REQUIREMENTS.md#nfr-perf-03-long-running-authoring-jobs
- description:

DATA_4f75874c_START
~~~text
OCR, conversion, and longer course-generation jobs **SHALL** expose processing, success, or failure status and use documented input limits and timeout bounds. These bounds **MUST** be specified separately from recommendation timing.

**Verification Method:** Test representative imports and authoring jobs with valid, invalid, and over-limit inputs, including processing failures and timeouts.
~~~
DATA_4f75874c_END
- acceptance:

DATA_70f8bacc_START
~~~text
- GIVEN an accepted import or authoring job, WHEN it is inspected during and after processing, THEN its status SHALL be available and it SHALL either produce a reviewable draft or reach a bounded failure state.
- GIVEN an input beyond a declared limit, WHEN it is submitted, THEN it SHALL be rejected with its limit explained and existing drafts SHALL NOT be lost.
~~~
DATA_70f8bacc_END
- scope: Non-functional requirements and acceptance criteria; NFR-PERF-03: Long-running authoring jobs

## REQ-NFR-PERF-04

- source: docs/REQUIREMENTS.md#nfr-perf-04-openai-spending-constraint
- description:

DATA_239a2060_START
~~~text
OpenAI testing and demonstration usage **MUST** remain within the $5 total allocation through usage tracking, bounded requests and retries, and spending controls with a safety margin. A portion of the allocation **SHALL** remain reserved for the demonstration.

**Verification Method:** Inspect configured spending controls and usage records, test budget refusal, and compare recorded OpenAI spend with the allocation.
~~~
DATA_239a2060_END
- acceptance:

DATA_96b15172_START
~~~text
- GIVEN the configured model costs, usage record, and reserved budget, WHEN a proposed request would exceed the remaining permitted allocation, THEN the application MUST refuse further paid work and explain the budget state while saved records remain available.
- GIVEN the completed testing and demonstration period, WHEN its recorded OpenAI spend is checked, THEN it MUST be at most $5 and any replayed examples MUST be identified as such.
~~~
DATA_96b15172_END
- scope: Non-functional requirements and acceptance criteria; NFR-PERF-04: OpenAI spending constraint

## REQ-NFR-UX-01

- source: docs/REQUIREMENTS.md#nfr-ux-01-accessible-core-workflows
- description:

DATA_f445d653_START
~~~text
The system **SHALL** target WCAG 2.2 Level AA across complete core workflows, including keyboard access, visible focus, labelled controls, understandable errors, sufficient contrast, and applicable instructional-media accessibility. Every path diagram **MUST** have an equivalent course list.

**Verification Method:** Use automated accessibility checks and manual keyboard and screen-reader evaluation of complete workflows, including the equivalent course list.
~~~
DATA_f445d653_END
- acceptance:

DATA_00485b83_START
~~~text
- GIVEN the implemented core workflows, WHEN they are checked against applicable Level A and AA criteria using automated and manual methods, THEN the checks SHALL pass; untested criteria SHALL remain identified as unverified.
- GIVEN keyboard or screen-reader navigation, WHEN the student uses the path list, THEN they SHALL be able to identify courses, prerequisite status, and progress and open available course content without relying on the diagram or colour alone.
~~~
DATA_00485b83_END
- scope: Non-functional requirements and acceptance criteria; NFR-UX-01: Accessible core workflows

## REQ-NFR-UX-02

- source: docs/REQUIREMENTS.md#nfr-ux-02-mobile-use-and-task-completion
- description:

DATA_1d734d5e_START
~~~text
Core screens **SHALL** support mobile layouts. In the planned usability evaluation, at least eight of ten participants **SHALL** independently find a recommendation, open its next course, and locate their progress.

**Verification Method:** Inspect the agreed mobile layouts and observe the defined tasks with ten actual usability participants.
~~~
DATA_1d734d5e_END
- acceptance:

DATA_1b603f28_START
~~~text
- GIVEN the agreed mobile test layouts, WHEN core workflows are used, THEN required information and controls SHALL remain usable without hover-only interaction.
- GIVEN ten actual usability participants and the defined tasks, WHEN outcomes are recorded, THEN at least eight participants SHALL complete the tasks without assistance. If participants or results are unavailable, the target SHALL remain unverified.
~~~
DATA_1b603f28_END
- scope: Non-functional requirements and acceptance criteria; NFR-UX-02: Mobile use and task completion

## REQ-NFR-MAINT-01

- source: docs/REQUIREMENTS.md#nfr-maint-01-shared-rules-and-versioned-records
- description:

DATA_eb3fecc9_START
~~~text
The implementation **MUST** use readable modules, keep business rules consistent across callers, use versioned learning-path contracts and traceable course and assessment versions, track data changes, and document a reproducible setup.

**Verification Method:** Review module responsibilities and shared rule owners, compare behaviour across callers, inspect version records, and reproduce the documented setup.
~~~
DATA_eb3fecc9_END
- acceptance:

DATA_45186cda_START
~~~text
- GIVEN the core modules, WHEN a maintainer reviews them, THEN module and function names MUST identify their responsibilities and the authorisation, grading, completion, and graph-validation rule owners MUST be identifiable.
- GIVEN the same grading, completion, or graph-validation input through different supported callers, WHEN it is processed, THEN the same authoritative rules MUST apply.
- GIVEN stored paths and assessment results, WHEN their versions and setup are inspected, THEN the applicable contracts and course versions MUST be identifiable and the documented setup MUST support reproduction of the demonstration environment.
~~~
DATA_45186cda_END
- scope: Non-functional requirements and acceptance criteria; NFR-MAINT-01: Shared rules and versioned records

## REQ-NFR-MAINT-02

- source: docs/REQUIREMENTS.md#nfr-maint-02-verification-of-critical-behaviour
- description:

DATA_6132ff11_START
~~~text
The completed prototype **MUST** pass the relevant static checks, build checks, and tests for the chosen stack. Tests **SHALL** cover authorisation, grading, prerequisites, graph validation, imports, and duplicate-completion protection.

**Verification Method:** Run the chosen stack's static checks, build checks, and critical-behaviour tests; review known defects against the completion criteria.
~~~
DATA_6132ff11_END
- acceptance:

DATA_7ebcbabb_START
~~~text
- GIVEN the completed implementation and representative valid and invalid cases, WHEN its required checks run, THEN they MUST pass and include the critical behaviours listed above.
- GIVEN a known critical defect in authorisation, scoring, or record preservation, WHEN completion is assessed, THEN the affected requirement MUST NOT be marked passed.
~~~
DATA_7ebcbabb_END
- scope: Non-functional requirements and acceptance criteria; NFR-MAINT-02: Verification of critical behaviour

## REQ-NFR-MAINT-03

- source: docs/REQUIREMENTS.md#nfr-maint-03-failure-recovery-and-record-preservation
- description:

DATA_9d87a84d_START
~~~text
Failed processing **MUST** preserve saved drafts and learning records and offer understandable recovery. Retries, revisions, diagnostic retakes, path deletion, and moderation **MUST** preserve the history required by the functional rules and prevent duplicate completion rewards.

**Verification Method:** Test processing failures and retries and compare drafts, learning history, and badges before and after the specified revisions, retakes, deletions, and moderation.
~~~
DATA_9d87a84d_END
- acceptance:

DATA_0371023b_START
~~~text
- GIVEN a saved draft, WHEN extraction or AI generation fails and is retried, THEN the saved content MUST remain available and unreviewed replacements MUST NOT be silently published.
- GIVEN learning history and a badge, WHEN applicable retries, revisions, retakes, path deletion, or moderation occur, THEN the historical records MUST remain and completion rewards MUST NOT be duplicated.

No production availability, backup-frequency, RPO, RTO, or scaling guarantee has been agreed. Recovery expectations here concern the specified failure and data-preservation cases.
~~~
DATA_0371023b_END
- scope: Non-functional requirements and acceptance criteria; NFR-MAINT-03: Failure recovery and record preservation

## REQ-product-acceptance-evidence

- source: docs/REQUIREMENTS.md#acceptance-evidence
- description:

DATA_467932de_START
~~~text
Technical acceptance requires recorded results for the functional and non-functional criteria above. Each AI workflow needs successful live integration evidence within the budget; routine tests and rehearsals may reuse clearly identified examples. The demonstration must cover the administrator, professor, and student journeys and the twelve example paths.

Faculty feedback applies to the lessons, questions, and recommendations actually reviewed. A professor attending the demonstration does not validate the entire catalogue. Student usability findings require actual participants and recorded tasks. Activities that have not occurred remain unverified, and unmet targets remain visible in the completion assessment.
~~~
DATA_467932de_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Acceptance evidence

## REQ-product-approved-prototype-specifications

- source: docs/REQUIREMENTS.md#approved-prototype-specifications
- description:

DATA_ccde0d36_START
~~~text
The following technical decisions are approved. Their owners retain the detailed definitions; approval does not prove implementation, live pricing, or acceptance success.

| Area | Approved definition and owner |
| --- | --- |
| Architecture, stack, and AI model | Component boundaries are in [ARCHITECTURE.md](../ARCHITECTURE.md); selected technologies, initial model, and environment arrangement are in [TECH_STACK.md](TECH_STACK.md). |
| Registration and access | Minimum [registration fields](DATA_MODEL.md#registration-fields) and the [identity, session, and MFA workflows](SYSTEM_DESIGN.md#identity-verification-and-recovery) are approved. Operational delivery/recovery items are tracked in OPEN_ITEMS.md. |
| Imports, OCR, and media | [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#import-limits-and-extraction-review) defines approved import/content limits, English OCR, unreadable-content handling, and extraction confirmation; its private-video section defines media delivery. |
| Paths and evidence | The [version-1 graph/evidence contract](SYSTEM_DESIGN.md#learning-path-graph-contract-version-1) and [canonical stored representation](DATA_MODEL.md#approved-saved-path-storage) are approved. |
| Archived access and retention | [DATA_MODEL.md](DATA_MODEL.md#course-availability-and-moderation) defines archived/unpublished access and [prototype preservation](DATA_MODEL.md#deletion-and-retention-during-the-prototype). Post-evaluation retention remains deferred under [OI-032](../OPEN_ITEMS.md#oi-032). |
| OpenAI spending | The shared $5 allocation and [phase ceilings, request/retry limits, reservations, and reconciliation](SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) are approved. Enforcement and live evidence are pending work, not undecided controls. |
~~~
DATA_ccde0d36_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Approved prototype specifications

## REQ-product-open-items

- source: docs/REQUIREMENTS.md#open-items
- description:

DATA_33627a85_START
~~~text
Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. The register separates early readiness/rubric and participation arrangements from feature-specific publication, implementation, and measurement dependencies. The functional requirements and acceptance criteria above remain authoritative.
~~~
DATA_33627a85_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Open items

## REQ-product-out-of-scope

- source: docs/REQUIREMENTS.md#out-of-scope
- description:

DATA_cf4d9a24_START
~~~text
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
~~~
DATA_cf4d9a24_END
- acceptance: Separate acceptance criteria absent; retain the source context and apply the formal criteria in docs/REQUIREMENTS.md.
- scope: Out of scope
