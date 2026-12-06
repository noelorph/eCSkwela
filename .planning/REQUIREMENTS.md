# Requirements: eCSkwela

**Defined:** 2026-11-17
**Core Value:** Students can review and adopt explained, prerequisite-aware supplementary learning paths grounded in their interests, distinct claimed skills, assessed evidence, and real published courses.

## Acceptance authority

This planning index preserves the 56 original formal IDs and verbatim requirement descriptions, including the NFR verification methods. All remain unchecked/Pending. A checkbox represents the full owning requirement, including each GIVEN/WHEN/THEN condition and its verification obligations. All THEN conditions must hold. Unavailable fixtures, participants, or evidence remain unverified. Use the [owning requirements](../docs/REQUIREMENTS.md#terms-and-verification) for current acceptance and the [staged clauses](intel/requirements.md) for the original ingestion record.

Each formal requirement has exactly one completion-owning phase in Traceability. Related rules must be enforced from the first affected workflow and rechecked as later callers/views appear; late ownership of cross-cutting acceptance never permits delayed security, input validation, recovery, history preservation, accessibility, or spending controls. Phase success criteria summarize the full criteria and do not narrow them.

## v1 Requirements

### Authentication

- [ ] **FR-AUTH-01**: The system **SHALL** accept registration with the required information and a requested student or professor role. Registration **MUST NOT** grant approved-user access or an administrator role by itself.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-01-registration) · [full staged criteria](intel/requirements.md#req-fr-auth-01).

- [ ] **FR-AUTH-02**: Administrators **SHALL** be able to approve or reject student and professor applications. Applicants **SHALL** be able to view their application status.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-02-application-decisions) · [full staged criteria](intel/requirements.md#req-fr-auth-02).

- [ ] **FR-AUTH-03**: Administrator roles **MUST** be provisioned through trusted setup or an authorised administrator. Role assignments **MUST NOT** depend on user-editable profile fields.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-03-administrator-provisioning) · [full staged criteria](intel/requirements.md#req-fr-auth-03).

- [ ] **FR-AUTH-04**: The system **SHALL** allow all three roles to sign in with registered credentials and enforce their current approval and account status.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-04-sign-in-and-account-status) · [full staged criteria](intel/requirements.md#req-fr-auth-04).

- [ ] **FR-AUTH-05**: Students, professors, and administrators **SHALL** be able to recover forgotten passwords and change their passwords through a validated account process.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-05-password-recovery-and-changes) · [full staged criteria](intel/requirements.md#req-fr-auth-05).

- [ ] **FR-AUTH-06**: The system **SHALL** allow users to sign out of their current device.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-auth-06-sign-out) · [full staged criteria](intel/requirements.md#req-fr-auth-06).

### Role and ownership

- [ ] **FR-ROLE-01**: Administrators **SHALL** be able to manage applications, accounts, roles, courses, and course drafts. Path administration **MUST** follow FR-PATH-08.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-role-01-administrator-management) · [full staged criteria](intel/requirements.md#req-fr-role-01).

- [ ] **FR-ROLE-02**: Professors **SHALL** be able to manage their own courses, drafts, and assessments and view authorised student progress in those courses.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-role-02-professor-ownership) · [full staged criteria](intel/requirements.md#req-fr-role-02).

- [ ] **FR-ROLE-03**: Students **SHALL** be able to manage their own bookmarks, enrollments, assessment attempts, progress, and accepted paths within the rules below.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-role-03-student-ownership) · [full staged criteria](intel/requirements.md#req-fr-role-03).

- [ ] **FR-ROLE-04**: Each role **SHALL** be able to update its own permitted profile information without changing its own authorisation fields.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-role-04-profile-management) · [full staged criteria](intel/requirements.md#req-fr-role-04).

### Profiles and evidence

- [ ] **FR-PROFILE-01**: Students **SHALL** be able to add and edit interests and self-reported skills. Interests describe what they want to explore.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-profile-01-interests-and-self-reported-skills) · [full staged criteria](intel/requirements.md#req-fr-profile-01).

- [ ] **FR-PROFILE-02**: The system **SHALL** distinguish claimed skills, assessed topic readiness, and course performance. It **MUST** identify missing evidence as unknown and exclude official university grades from personalisation.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-profile-02-evidence-and-interpretation) · [full staged criteria](intel/requirements.md#req-fr-profile-02).

### Diagnostics

- [ ] **FR-DIAG-01**: Students **MUST** complete the baseline diagnostic before the system generates a personalised path. All completed diagnostic scores **SHALL** permit recommendations. Course enrollment and study **MUST** remain available before diagnostic completion.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-diag-01-mandatory-baseline-diagnostic) · [full staged criteria](intel/requirements.md#req-fr-diag-01).

- [ ] **FR-DIAG-02**: The baseline **SHALL** use a shared, professor-reviewed question set covering relevant foundations, with questions mapped to topics or skills. Its results **MUST** remain separate from course-completion assessments.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-diag-02-shared-diagnostic-content) · [full staged criteria](intel/requirements.md#req-fr-diag-02).

- [ ] **FR-DIAG-03**: Students **SHALL** be able to retake the diagnostic. The system **MUST** preserve previous attempts and use the latest completed results for new recommendations without rewriting accepted paths or earned achievements.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-diag-03-diagnostic-retakes) · [full staged criteria](intel/requirements.md#req-fr-diag-03).

### Course authoring and imports

- [ ] **FR-COURSE-01**: Professors **SHALL** be able to create and edit their own courses, save incomplete drafts, and delete unpublished drafts.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-01-courses-and-incomplete-drafts) · [full staged criteria](intel/requirements.md#req-fr-course-01).

- [ ] **FR-COURSE-02**: Each course **SHALL** use a video-based format or a blog-like text format with navigable lessons or pages.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-02-course-formats) · [full staged criteria](intel/requirements.md#req-fr-course-02).

- [ ] **FR-COURSE-03**: Professors **SHALL** be able to import text-readable PDFs, scanned PDFs through OCR, DOCX documents, and PPTX presentations into text-course drafts.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-03-supported-document-imports) · [full staged criteria](intel/requirements.md#req-fr-course-03).

- [ ] **FR-COURSE-04**: Document processing **SHALL** extract usable text, apply OCR where needed, preserve source material and available page or slide references, and report extraction failures or unreadable portions.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-04-extraction-ocr-and-source-references) · [full staged criteria](intel/requirements.md#req-fr-course-04).

- [ ] **FR-COURSE-05**: The system **SHALL** validate structured source content, generate an editable text-course draft grounded in that content, and require professor review before assessment generation and publication.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-05-ai-assisted-course-drafting) · [full staged criteria](intel/requirements.md#req-fr-course-05).

- [ ] **FR-COURSE-06**: Professors **SHALL** review and publish their own courses without administrator publication approval. Publication **MUST** require the course review and at least one reviewed assessment.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-06-publication) · [full staged criteria](intel/requirements.md#req-fr-course-06).

- [ ] **FR-COURSE-07**: The system **MUST** preserve the course and assessment versions associated with existing results. Relevant lesson changes **SHALL** require renewed assessment review before publication. Published-course changes and administrative moderation **MUST NOT** erase student history.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-course-07-revisions-and-moderation) · [full staged criteria](intel/requirements.md#req-fr-course-07).

### Assessments

- [ ] **FR-ASSESS-01**: Professors **SHALL** be able to manually author and edit assessments using multiple-choice and true/false questions with reviewed answer keys and topic associations. The backend **MUST** calculate diagnostic and course results using the applicable reviewed keys and published rules.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-assess-01-question-formats-and-grading) · [full staged criteria](intel/requirements.md#req-fr-assess-01).

- [ ] **FR-ASSESS-02**: The system **SHALL** allow assessment drafting from a reviewed text-course version. Generated questions **MUST** include answers, explanations, and lesson references for professor review before publication.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-assess-02-text-course-assessment-generation) · [full staged criteria](intel/requirements.md#req-fr-assess-02).

- [ ] **FR-ASSESS-03**: Professors **SHALL** author video-course assessments manually. AI assessment generation **MUST** be unavailable for video courses.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-assess-03-video-course-assessments) · [full staged criteria](intel/requirements.md#req-fr-assess-03).

- [ ] **FR-ASSESS-04**: Professors **SHALL** define passing scores, attempt rules, and required assessments before publication. Student attempts **MUST** follow the applicable published policy.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-assess-04-published-assessment-policies) · [full staged criteria](intel/requirements.md#req-fr-assess-04).

### Learning records

- [ ] **FR-LEARN-01**: Approved students **SHALL** be able to enroll immediately without a separate enrollment approval. Unmet prerequisites **MUST NOT** block enrollment, study, or assessment attempts, and **SHALL** be identified as conditions remaining for completion.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-01-immediate-enrollment-and-study) · [full staged criteria](intel/requirements.md#req-fr-learn-01).

- [ ] **FR-LEARN-02**: Students **SHALL** be able to save and remove course bookmarks independently of enrollment.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-02-course-bookmarks) · [full staged criteria](intel/requirements.md#req-fr-learn-02).

- [ ] **FR-LEARN-03**: Students **SHALL** have a dashboard overview and a dedicated course-progress view using consistent underlying records. Shared courses **MUST** use the same student progress across saved paths.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-03-student-progress-views) · [full staged criteria](intel/requirements.md#req-fr-learn-03).

- [ ] **FR-LEARN-04**: Professors **SHALL** be able to view enrolled students' progress in their own courses without receiving access to unrelated private learning records.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-04-professor-progress-views) · [full staged criteria](intel/requirements.md#req-fr-learn-04).

- [ ] **FR-LEARN-05**: The backend **MUST** mark a course complete only after its required lesson conditions, assessment passing conditions, and prerequisite course completions are satisfied. Assessment results earned earlier **MUST** remain stored.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-05-verified-course-completion) · [full staged criteria](intel/requirements.md#req-fr-learn-05).

- [ ] **FR-LEARN-06**: Verified course completion **SHALL** issue one eCSkwela completion badge per student per course. The badge **SHALL** identify the course and completion date and remain available across saved paths and path deletion.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-learn-06-completion-badges) · [full staged criteria](intel/requirements.md#req-fr-learn-06).

### Recommendations and paths

- [ ] **FR-PATH-01**: After diagnostic completion, students **SHALL** be able to request a specialisation path using their interests, claimed skills, diagnostic results, course performance, and completed courses. The explanation **MUST** identify the evidence, readiness gaps, and reasons for the proposed sequence.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-01-explained-personal-recommendations) · [full staged criteria](intel/requirements.md#req-fr-path-01).

- [ ] **FR-PATH-02**: Recommendations **MUST** use courses that exist in the published catalogue and explain gaps when suitable courses are unavailable. Archived or unavailable courses **MUST NOT** be presented as available new recommendations.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-02-catalogue-grounding) · [full staged criteria](intel/requirements.md#req-fr-path-02).

- [ ] **FR-PATH-03**: Learning paths **MUST** follow one versioned JSON graph format. Validation **SHALL** check course references, unique nodes, prerequisite completeness and sequence, and circular dependencies, accounting for prerequisites the student has already completed.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-03-graph-contract-and-prerequisites) · [full staged criteria](intel/requirements.md#req-fr-path-03).

- [ ] **FR-PATH-04**: Students **SHALL** preview a validated recommendation and explicitly accept it before it becomes an approved saved path.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-04-preview-and-acceptance) · [full staged criteria](intel/requirements.md#req-fr-path-04).

- [ ] **FR-PATH-05**: Approved paths **SHALL** persist across sessions and render as interactive diagrams with an equivalent course list. Course entries **SHALL** navigate to the referenced course, with prerequisite and availability status shown clearly.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-05-persistent-diagrams-and-course-navigation) · [full staged criteria](intel/requirements.md#req-fr-path-05).

- [ ] **FR-PATH-06**: Students **SHALL** be able to request revised recommendations. Profile changes, diagnostic retakes, and new results **MUST NOT** silently replace accepted paths. Replacement recommendations **MUST** receive student acceptance.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-06-requested-revisions) · [full staged criteria](intel/requirements.md#req-fr-path-06).

- [ ] **FR-PATH-07**: Students **SHALL** be able to delete their own saved paths without deleting course enrollments, progress, assessment history, completion records, or badges.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-07-path-deletion) · [full staged criteria](intel/requirements.md#req-fr-path-07).

- [ ] **FR-PATH-08**: Administrators **SHALL** be able to inspect and archive paths with a recorded reason. They **MUST NOT** silently edit or replace student-approved recommendations. Replacement recommendations **MUST** receive student acceptance.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-path-08-administrative-path-moderation) · [full staged criteria](intel/requirements.md#req-fr-path-08).

### Demonstration

- [ ] **FR-DEMO-01**: The demonstration catalogue **MUST** support at least one small, usable example path for every specialisation listed above, with actual sample lessons, reviewed assessments, and valid prerequisite relationships where applicable. Shared foundation courses **MAY** serve several paths.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-demo-01-coverage-of-all-twelve-specialisations) · [full staged criteria](intel/requirements.md#req-fr-demo-01).

- [ ] **FR-DEMO-02**: Demonstration content and test accounts **MUST** be identified as such. Professor-role test actions **MUST NOT** be reported as independent faculty validation; feedback and usability results **MUST** describe activities actually performed.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#fr-demo-02-sample-content-and-evidence-labels) · [full staged criteria](intel/requirements.md#req-fr-demo-02).

### Security

- [ ] **NFR-SEC-01**: The system **MUST** enforce permissions in server operations, data access, and file access. Account status and role changes **MUST** affect the next protected operation.

  **Verification Method:** Run role and ownership integration tests across protected endpoints, records, and files, including existing sessions after permission or account-status changes.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-sec-01-authorisation-across-access-boundaries) · [full staged criteria](intel/requirements.md#req-nfr-sec-01).

- [ ] **NFR-SEC-02**: The system **MUST** use verified identities, protected credentials, secure connections, and private file access. Administrator operations **MUST** require MFA. Secrets **MUST NOT** appear in public clients or ordinary logs.

  **Verification Method:** Test identity verification, account recovery, and administrator MFA; inspect transport, credential storage, client payloads, file access, and logs.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-sec-02-identity-and-credential-protection) · [full staged criteria](intel/requirements.md#req-nfr-sec-02).

- [ ] **NFR-SEC-03**: Uploads and displayed content **MUST** be validated and sanitised. Document contents **MUST** be treated as untrusted AI input. AI workflows **MUST NOT** grant roles, publish courses, override authoritative grades, or issue badges.

  **Verification Method:** Test uploads and rendered content containing executable markup or instructions to change permissions and scores; attempt the protected actions directly.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-sec-03-untrusted-input-and-ai-permissions) · [full staged criteria](intel/requirements.md#req-nfr-sec-03).

- [ ] **NFR-SEC-04**: AI requests **MUST** contain only information necessary for the task. Private student records, assessment keys, credentials, and tokens **MUST** remain restricted to authorised use and **MUST NOT** appear in unrelated responses or ordinary logs.

  **Verification Method:** Inspect student-facing payloads, AI request context, and logs; test access to assessment keys from unauthorised accounts.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-sec-04-minimum-disclosure) · [full staged criteria](intel/requirements.md#req-nfr-sec-04).

- [ ] **NFR-SEC-05**: The system **MUST** record sensitive administrative actions, including application decisions, role changes, course moderation, and path archiving, without unnecessary personal content. Moderation and archiving **MUST** retain their reasons.

  **Verification Method:** Inspect audit records for administrative actions and test unauthorised attempts to modify protected history.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-sec-05-administrative-audit-records) · [full staged criteria](intel/requirements.md#req-nfr-sec-05).

### Performance and spending

- [ ] **NFR-PERF-01**: In the documented reference environment and workload, core pages **SHALL** become usable within three seconds for at least 95% of measured visits, and ordinary reads and writes **SHALL** complete within one second at the 95th percentile.

  **Verification Method:** Measure core page and ordinary-operation timings in the documented reference environment; calculate percentiles and record failures.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-perf-01-core-interaction-targets) · [full staged criteria](intel/requirements.md#req-nfr-perf-01).

- [ ] **NFR-PERF-02**: Recommendation requests **SHALL** be acknowledged within one second and target a validated result within thirty seconds at the 95th percentile. A request reaching sixty seconds without a result **MUST** receive clear failure or retry handling.

  **Verification Method:** Measure live recommendation acknowledgement and validated-result timings; test controlled delays and timeouts and report their outcomes.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-perf-02-recommendation-latency-and-timeout) · [full staged criteria](intel/requirements.md#req-nfr-perf-02).

- [ ] **NFR-PERF-03**: OCR, conversion, and longer course-generation jobs **SHALL** expose processing, success, or failure status and use documented input limits and timeout bounds. These bounds **MUST** be specified separately from recommendation timing.

  **Verification Method:** Test representative imports and authoring jobs with valid, invalid, and over-limit inputs, including processing failures and timeouts.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-perf-03-long-running-authoring-jobs) · [full staged criteria](intel/requirements.md#req-nfr-perf-03).

- [ ] **NFR-PERF-04**: OpenAI testing and demonstration usage **MUST** remain within the $5 total allocation through usage tracking, bounded requests and retries, and spending controls with a safety margin. A portion of the allocation **SHALL** remain reserved for the demonstration.

  **Verification Method:** Inspect configured spending controls and usage records, test budget refusal, and compare recorded OpenAI spend with the allocation.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-perf-04-openai-spending-constraint) · [full staged criteria](intel/requirements.md#req-nfr-perf-04).

### Usability and accessibility

- [ ] **NFR-UX-01**: The system **SHALL** target WCAG 2.2 Level AA across complete core workflows, including keyboard access, visible focus, labelled controls, understandable errors, sufficient contrast, and applicable instructional-media accessibility. Every path diagram **MUST** have an equivalent course list.

  **Verification Method:** Use automated accessibility checks and manual keyboard and screen-reader evaluation of complete workflows, including the equivalent course list.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-ux-01-accessible-core-workflows) · [full staged criteria](intel/requirements.md#req-nfr-ux-01).

- [ ] **NFR-UX-02**: Core screens **SHALL** support mobile layouts. In the planned usability evaluation, at least eight of ten participants **SHALL** independently find a recommendation, open its next course, and locate their progress.

  **Verification Method:** Inspect the agreed mobile layouts and observe the defined tasks with ten actual usability participants.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-ux-02-mobile-use-and-task-completion) · [full staged criteria](intel/requirements.md#req-nfr-ux-02).

### Maintainability and recovery

- [ ] **NFR-MAINT-01**: The implementation **MUST** use readable modules, keep business rules consistent across callers, use versioned learning-path contracts and traceable course and assessment versions, track data changes, and document a reproducible setup.

  **Verification Method:** Review module responsibilities and shared rule owners, compare behaviour across callers, inspect version records, and reproduce the documented setup.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-maint-01-shared-rules-and-versioned-records) · [full staged criteria](intel/requirements.md#req-nfr-maint-01).

- [ ] **NFR-MAINT-02**: The completed prototype **MUST** pass the relevant static checks, build checks, and tests for the chosen stack. Tests **SHALL** cover authorisation, grading, prerequisites, graph validation, imports, and duplicate-completion protection.

  **Verification Method:** Run the chosen stack's static checks, build checks, and critical-behaviour tests; review known defects against the completion criteria.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-maint-02-verification-of-critical-behaviour) · [full staged criteria](intel/requirements.md#req-nfr-maint-02).

- [ ] **NFR-MAINT-03**: Failed processing **MUST** preserve saved drafts and learning records and offer understandable recovery. Retries, revisions, diagnostic retakes, path deletion, and moderation **MUST** preserve the history required by the functional rules and prevent duplicate completion rewards.

  **Verification Method:** Test processing failures and retries and compare drafts, learning history, and badges before and after the specified revisions, retakes, deletions, and moderation.

  Acceptance: [owning source](../docs/REQUIREMENTS.md#nfr-maint-03-failure-recovery-and-record-preservation) · [full staged criteria](intel/requirements.md#req-nfr-maint-03).

## Supplementary product context

These 17 retained entries preserve source scope, outcomes, roles, stories, evidence duties, dependencies, and exclusions. They are context references, not additional formal feature IDs or permission to defer any formal criterion. Complete content remains in the linked sources and staged entries.

| Retained entry | Owning source | Full staged context |
| --- | --- | --- |
| REQ-goals-project-purpose | [Project purpose](../GOALS.md#project-purpose) | [Preserved entry](intel/requirements.md#req-goals-project-purpose) |
| REQ-goals-desired-outcomes | [Desired outcomes](../GOALS.md#desired-outcomes) | [Preserved entry](intel/requirements.md#req-goals-desired-outcomes) |
| REQ-goals-success-conditions | [Success conditions](../GOALS.md#success-conditions) | [Preserved entry](intel/requirements.md#req-goals-success-conditions) |
| REQ-goals-scope | [Scope](../GOALS.md#scope) | [Preserved entry](intel/requirements.md#req-goals-scope) |
| REQ-goals-non-goals | [Non-goals](../GOALS.md#non-goals) | [Preserved entry](intel/requirements.md#req-goals-non-goals) |
| REQ-goals-technical-and-operational-constraints | [Technical and operational constraints](../GOALS.md#technical-and-operational-constraints) | [Preserved entry](intel/requirements.md#req-goals-technical-and-operational-constraints) |
| REQ-goals-security-reliability-and-recovery-expectations | [Security, reliability, and recovery expectations](../GOALS.md#security-reliability-and-recovery-expectations) | [Preserved entry](intel/requirements.md#req-goals-security-reliability-and-recovery-expectations) |
| REQ-goals-open-items | [Open items](../GOALS.md#open-items) | [Preserved entry](intel/requirements.md#req-goals-open-items) |
| REQ-product-scope-and-constraints | [Scope and constraints](../docs/REQUIREMENTS.md#scope-and-constraints) | [Preserved entry](intel/requirements.md#req-product-scope-and-constraints) |
| REQ-product-supported-specialisations | [Supported specialisations](../docs/REQUIREMENTS.md#supported-specialisations) | [Preserved entry](intel/requirements.md#req-product-supported-specialisations) |
| REQ-product-terms-and-verification | [Terms and verification](../docs/REQUIREMENTS.md#terms-and-verification) | [Preserved entry](intel/requirements.md#req-product-terms-and-verification) |
| REQ-product-user-roles | [User roles](../docs/REQUIREMENTS.md#user-roles) | [Preserved entry](intel/requirements.md#req-product-user-roles) |
| REQ-product-user-stories | [User stories](../docs/REQUIREMENTS.md#user-stories) | [Preserved entry](intel/requirements.md#req-product-user-stories) |
| REQ-product-acceptance-evidence | [Acceptance evidence](../docs/REQUIREMENTS.md#acceptance-evidence) | [Preserved entry](intel/requirements.md#req-product-acceptance-evidence) |
| REQ-product-approved-prototype-specifications | [Approved prototype specifications](../docs/REQUIREMENTS.md#approved-prototype-specifications) | [Preserved entry](intel/requirements.md#req-product-approved-prototype-specifications) |
| REQ-product-open-items | [Open items](../docs/REQUIREMENTS.md#open-items) | [Preserved entry](intel/requirements.md#req-product-open-items) |
| REQ-product-out-of-scope | [Out of scope](../docs/REQUIREMENTS.md#out-of-scope) | [Preserved entry](intel/requirements.md#req-product-out-of-scope) |

### Supported specialisations and role journeys

All twelve require at least one small, usable example path with actual sample lessons, reviewed assessments, and valid prerequisites: Software Engineering; Artificial Intelligence; Machine Learning; Mobile Development; UI/UX Design; Web Development; Data Science; Cloud Computing; Game Development; Cybersecurity; Human-computer Interaction; Theory of Computation. Shared foundation courses and student/course progress can serve several paths. Category labels alone do not satisfy coverage.

Preserve all **23 user stories** and their formal mappings in [source stories](../docs/REQUIREMENTS.md#user-stories) and [staged stories](intel/requirements.md#req-product-user-stories). The **three roles** retain their [source permissions](../docs/REQUIREMENTS.md#user-roles): administrator management/moderation, professor-owned authoring/assessments and authorised progress, and student-owned learning and explicitly adopted paths. Role-test accounts do not substitute for independent faculty feedback or actual student participants.

### Evidence required for acceptance

[Acceptance evidence](../docs/REQUIREMENTS.md#acceptance-evidence) requires recorded functional/NFR outcomes, all role journeys and twelve paths, and successful controlled live integration evidence for each AI workflow within the one governing budget. Mocked/replayed results must be labelled. Faculty findings identify examples/versions actually reviewed; attendance does not validate the entire catalogue. Usability requires ten actual participants and at least eight independent successes on the three defined tasks. Missing activities or unmet criteria cannot count as passed.

Technical completion, demonstration readiness, and educational evaluation retain the separate meanings in [GOALS.md](../GOALS.md#meaning-of-completion). [OPEN_ITEMS.md](../OPEN_ITEMS.md) remains the sole register for decisions, inputs, implementation, verification, responsibility, and milestone dependencies; this file does not duplicate its statuses. Early rubric/readiness/participant arrangements must not wait for the final phase. No universal readiness or passing threshold, attempt policy, evaluation rubric, sender, or measurement condition is invented.

## v2 Requirements

No formal v1 requirement is deferred by this scaffold. [OI-032](../OPEN_ITEMS.md#oi-032) and [OI-033](../OPEN_ITEMS.md#oi-033) retain their explicitly deferred post-prototype scope and are not blanket prototype blockers.

## Out of Scope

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

The evidence does not establish practical programming proficiency, comprehensive curricula, or broader educational/employment outcomes beyond what is actually measured. Exclusions do not remove the approved prototype security, history, recovery, and verification duties.

## Traceability

| Requirement | Phase | Status |
| --- | --- | --- |
| FR-AUTH-01 | Phase 1 | Pending |
| FR-AUTH-02 | Phase 1 | Pending |
| FR-AUTH-03 | Phase 1 | Pending |
| FR-AUTH-04 | Phase 1 | Pending |
| FR-AUTH-05 | Phase 1 | Pending |
| FR-AUTH-06 | Phase 1 | Pending |
| FR-ROLE-01 | Phase 4 | Pending |
| FR-ROLE-02 | Phase 2 | Pending |
| FR-ROLE-03 | Phase 4 | Pending |
| FR-ROLE-04 | Phase 1 | Pending |
| FR-PROFILE-01 | Phase 4 | Pending |
| FR-PROFILE-02 | Phase 4 | Pending |
| FR-DIAG-01 | Phase 4 | Pending |
| FR-DIAG-02 | Phase 2 | Pending |
| FR-DIAG-03 | Phase 4 | Pending |
| FR-COURSE-01 | Phase 2 | Pending |
| FR-COURSE-02 | Phase 3 | Pending |
| FR-COURSE-03 | Phase 3 | Pending |
| FR-COURSE-04 | Phase 3 | Pending |
| FR-COURSE-05 | Phase 4 | Pending |
| FR-COURSE-06 | Phase 2 | Pending |
| FR-COURSE-07 | Phase 4 | Pending |
| FR-ASSESS-01 | Phase 2 | Pending |
| FR-ASSESS-02 | Phase 4 | Pending |
| FR-ASSESS-03 | Phase 2 | Pending |
| FR-ASSESS-04 | Phase 2 | Pending |
| FR-LEARN-01 | Phase 2 | Pending |
| FR-LEARN-02 | Phase 2 | Pending |
| FR-LEARN-03 | Phase 4 | Pending |
| FR-LEARN-04 | Phase 2 | Pending |
| FR-LEARN-05 | Phase 2 | Pending |
| FR-LEARN-06 | Phase 4 | Pending |
| FR-PATH-01 | Phase 4 | Pending |
| FR-PATH-02 | Phase 4 | Pending |
| FR-PATH-03 | Phase 4 | Pending |
| FR-PATH-04 | Phase 4 | Pending |
| FR-PATH-05 | Phase 4 | Pending |
| FR-PATH-06 | Phase 4 | Pending |
| FR-PATH-07 | Phase 4 | Pending |
| FR-PATH-08 | Phase 4 | Pending |
| FR-DEMO-01 | Phase 4 | Pending |
| FR-DEMO-02 | Phase 5 | Pending |
| NFR-SEC-01 | Phase 5 | Pending |
| NFR-SEC-02 | Phase 5 | Pending |
| NFR-SEC-03 | Phase 5 | Pending |
| NFR-SEC-04 | Phase 5 | Pending |
| NFR-SEC-05 | Phase 5 | Pending |
| NFR-PERF-01 | Phase 5 | Pending |
| NFR-PERF-02 | Phase 4 | Pending |
| NFR-PERF-03 | Phase 3 | Pending |
| NFR-PERF-04 | Phase 5 | Pending |
| NFR-UX-01 | Phase 5 | Pending |
| NFR-UX-02 | Phase 5 | Pending |
| NFR-MAINT-01 | Phase 5 | Pending |
| NFR-MAINT-02 | Phase 5 | Pending |
| NFR-MAINT-03 | Phase 5 | Pending |

**Coverage:** 56 formal v1 requirements (42 FR, 14 NFR); 56 mapped exactly once; 0 unmapped; 0 duplicates. Supplementary context: 17 retained entries, counted separately.

---
*Last updated: 2026-11-17 after approved ingestion and phase mapping.*
