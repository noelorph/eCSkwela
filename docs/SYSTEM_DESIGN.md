# eCSkwela system design

**Status:** Approved system-design baseline. Outstanding inputs, implementation, and evidence are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

**Last updated:** 2026-11-21

## Purpose and ownership

This file owns detailed interactions, request and processing contracts, state transitions, concurrency, and recovery. [ARCHITECTURE.md](../ARCHITECTURE.md) owns component responsibilities, [DATA_MODEL.md](DATA_MODEL.md) owns records and constraints, and [TECH_STACK.md](TECH_STACK.md) owns technologies and environment targets. [GOALS.md](../GOALS.md) and [REQUIREMENTS.md](REQUIREMENTS.md) own scope and acceptance criteria.

The sections below define the approved workflows and contracts. [OPEN_ITEMS.md](../OPEN_ITEMS.md) is the single delivery register and identifies decisions, human inputs, implementation, verification, responsibility, and affected milestones. Approval of these contracts does not establish implemented or verified behaviour.

## Protected operation boundary

Every protected caller uses the shared backend rule owners identified in ARCHITECTURE.md. Server, data, and file access enforce current account status, role, ownership, and the applicable MFA requirement. A repeated request does not bypass a fresh access check. Browser-provided scores, permissions, and completion claims are not authoritative.

Inputs and generated outputs use Zod for shape validation and the responsible backend component for business validation. Only the information authorised for the caller is returned. The approved authentication and file-access boundaries are defined below; delivery status is tracked in OPEN_ITEMS.md.

## Identity verification and recovery

Supabase Auth owns email/password authentication, email confirmation, password-recovery authorisations, credentials, sessions, and factors. A student or professor submits a signup with the requested role. When Auth confirms that identity's email, a database trigger provisions the linked profile, pending application, and pending access record in the same database operation. Uniqueness constraints preserve one set of records on repeat provisioning. Trusted administrator provisioning establishes its profile and protected access through the separate workflow below.

Email confirmation and administrator approval are separate checks. A confirmed applicant signs in with a password to read their own application status. The applicant can refresh the status and use the displayed continuation to the authorised role home after approval. Student or professor functions require a verified identity, a live password-authenticated session, and current approved, active access. Public registration can request the student or professor role only.

For a well-formed link, the confirmation and recovery callbacks present a form on `GET`. An explicit same-origin `POST` redeems the link for its intended purpose with an isolated Supabase Auth client, then redirects to a fixed application destination. The application uses the configured HTTPS origin for public callbacks and supports HTTP on loopback for local development. See the [callback origin check](../src/features/accounts/authentication/callbacks/email-link.server.ts).

Confirmation verifies the email, attempts to revoke the temporary Auth session, and preserves the browser's existing sign-in state. The in-flight confirmation guard rejects overlapping submissions for the same link in one application process. The resend screen uses a browser-scoped 60-second cooldown maintained by the application. Supabase Auth owns delivery and its limits. Valid resend submissions receive the same guidance across account states. See the [confirmation callback](../src/app/auth/confirm/route.ts) and [resend action](../src/features/accounts/applications/registration/actions/resend-confirmation.ts).

Password recovery validates the provider's authorisation before showing the reset form. The browser receives a short-lived HttpOnly handle. Postgres binds the encrypted Auth authorisation to one form for up to ten minutes, subject to the earlier token expiry. Application instances share the recovery store and a server-only encryption key. The backend verifies the identity, session, form, and expiry, then atomically claims the record before submitting the password replacement to Auth. A transient lookup failure before the claim offers retry. A successful replacement returns the user to password sign-in. Auth stores the password, and the recovery store records the link fingerprint and sealed session authorisation. Keep raw passwords and link tokens out of application records and ordinary logs. See the [recovery records](DATA_MODEL.md#identity-and-personalisation) and [recovery implementation](../src/features/accounts/authentication/password/recovery/password-recovery.server.ts).

Confirmation and password-recovery emails use the approved no-cost custom SMTP arrangement. Record actual message receipt and the callback journey for each applicable hosted target under OI-003. See the [email arrangement](TECH_STACK.md#authentication-email-arrangement) and [delivery evidence](../OPEN_ITEMS.md#oi-003).

## Administrator MFA

Administrators use Supabase Auth authenticator-app codes (TOTP). The trusted setup command checks the intended project and confirmed target identity. A registered operator authorises setup through a live session. The command enrols and verifies the factor before assigning the role and binding that factor to the account. The assignment and operator-attributed audit event commit together. See the [trusted provisioning command](../scripts/provision-trusted-administrator.ts).

A password-authenticated administrator opens the dedicated browser challenge for the already enrolled factor. Administrative operations require the current approved, active administrator role and a live `aal2` session verified with that bound factor. UI routing, backend operations, and database permissions enforce this boundary. Auth owns the factors and their secrets. See the [challenge rules](../src/features/accounts/authentication/mfa/mutations/verify-totp.server.ts) and [Supabase MFA documentation](https://supabase.com/docs/guides/auth/auth-mfa).

Lost-authenticator recovery is a manual trusted-setup operation authorised by the project owner. The owner verifies the administrator's university ID and account email in person without retaining an ID copy. Once the recovery request is verified, revoke all of that administrator's sessions before resetting the factor. Confirm revocation before proceeding; an uncertain result does not authorise the reset or restore access.

After the factor reset, require fresh sign-in and TOTP enrolment and verification before administrative functions resume. The recovery operation preserves the protected role and account status and records the required administrative audit evidence. Password recovery still requires its own valid Auth authorisation. Implementation and verification of this selected procedure remain under [OI-004](../OPEN_ITEMS.md#oi-004) and must be completed before the affected administrator authentication and recovery workflows are complete.

## Current access and current-device sign-out

For each protected user operation, verify the Supabase credential and check current account status, the operation's applicable role and approval requirements, ownership, and applicable MFA. The limited application-status and identity flows do not grant approved-role functions. Confirm that the verified token's `session_id` still identifies the same user's live `auth.sessions` record. Signed-token validity alone is insufficient for the next-operation restriction required by FR-AUTH-06 and NFR-SEC-01.

Current-device sign-out verifies the caller's Auth session independently of application-role eligibility. When the session is live, the backend revokes it and confirms its absence before clearing the browser session cookies. If Auth already confirms the session has ended, the backend clears the stale cookies. An uncertain result leaves the user a retry action. Subsequent protected operations reject the former session even while its access token is within its original lifetime. See the [sign-out implementation](../src/features/accounts/authentication/sessions/mutations/revoke-current-session.server.ts) and [Supabase session documentation](https://supabase.com/docs/guides/auth/sessions).

Protected Server Components, Server Actions, Route Handlers, direct database access, and private-file access enforce the current checks. Database grants and RLS must not leave a direct route that accepts a revoked session or outdated role after the backend refuses it. Narrow internal lookups may inspect protected access state and Auth session records without granting ordinary clients general access to those tables. They derive identity from verified authentication context and follow the database-function privilege rules in DATA_MODEL.md.

Do not persistently cache a prior permission or live-session decision across protected operations. Suspension, deactivation, or role removal affects the next protected operation. This design adds database checks; its latency and consistency require integration and performance verification.

## Private-file delivery

Private uploaded files are served through authenticated Next.js Route Handlers. Before each transfer, including a new range request where supported, the handler verifies the live session and current account access, checks the requested file's ownership and authorised use, and obtains the permitted bytes from private Supabase Storage. Student-readable course content does not automatically grant access to a professor's original import files.

Storage remains private with matching grants and RLS. Direct Storage access must not bypass the current-session, role, or ownership rules. Privileged worker or backend file access remains restricted to its authorised processing purpose; it does not turn a browser-supplied file identifier into permission.

The handler returns the file bytes through the authorised request rather than issuing a browser-held signed download URL that bypasses the next application access check. Protected file responses must not be publicly cached or reused to bypass that check. Access changes govern subsequent requests; bytes already delivered are not revocable. Document and video limits are defined below. Implementation and evidence are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

## Request interfaces

| Interface | Approved use |
| --- | --- |
| Server Components | Load initial page data by calling the shared backend directly. |
| Server Actions | Handle form submissions and mutations, including short requests that persist background work and return a job reference. |
| Route Handlers | Handle Auth email callbacks, protected file transfers, and job-status requests. |

Each protected entry point authenticates and authorises its caller, validates untrusted input, and invokes the same backend rule owners. Server Components do not need an HTTP call to the application's own Route Handlers to reuse those rules. The separate worker imports the shared implementations directly.

An AI or OCR request returns after durable job creation; it does not keep a Server Action open until processing completes. File transfers follow the authenticated delivery boundary above and their own validation. Delivery status is tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

These choices follow the installed Next.js guides under `node_modules/next/dist/docs/`, particularly the fetching-data, Server Actions, Route Handlers, and data-security guides. The public [Server Actions documentation](https://nextjs.org/docs/app/getting-started/mutating-data) and [Route Handlers documentation](https://nextjs.org/docs/app/getting-started/route-handlers) provide supporting context; implementation must use the installed version's APIs and security rules.

## Error responses and recovery

Expected operation failures use a consistent application response containing a stable error code, a clear user-facing message, relevant field errors when applicable, and a request reference. Route Handlers also use the appropriate HTTP status; Server Actions return the equivalent application error information. Framework control flow and unexpected server exceptions are handled at their appropriate boundaries without exposing raw exceptions, secrets, or unrelated records.

| Failure category | Interface behaviour |
| --- | --- |
| Validation | Identify the relevant input errors so the user can correct the submission. |
| Authentication | Explain that sign-in or the applicable identity check is required. |
| Permission | Refuse the operation without exposing unauthorised record contents. |
| Stale draft or conflicting repeat | Explain the conflict, preserve saved work, and require the user to use the current version. |
| Budget | Explain that further paid work is unavailable under the current spending allowance; saved records remain accessible. |
| Service | Explain the unavailable or failed operation and provide a safe next step without treating an uncertain outcome as success. |

The request reference connects the visible failure to appropriately restricted diagnostic records. It is not an authorisation token. Recovery uses the saved job or operation identity where available; a lost response does not justify silently duplicating a write or paid request. Recovery follows the retry and deadline rules below; executable workflow delivery is tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

### Temporary action feedback

Show action confirmations and general action failures as dismissible toasts. Success and informational toasts display for five seconds. Warning and error toasts display for eight seconds. Pause the timer while the pointer or keyboard focus is inside the toast. Announce errors as alerts and other messages politely without moving focus. Fit toasts within the viewport and keep dismissal available inside an active modal.

A new action can show its result again even when the message repeats. Keep field errors, progress, recorded outcomes, and required recovery controls available in context. Dismissing a toast does not cancel the action or change its result.

## Job status and polling

| Application job state | Meaning |
| --- | --- |
| `queued` | The job and queue delivery reference were durably accepted and await execution. |
| `running` | A worker is processing the job. |
| `succeeded` | The validated result and terminal status were committed. The result still follows its professor-review or student-acceptance workflow. |
| `failed` | The job ended unsuccessfully, with an explained failure and an appropriate recovery option. |

Timeouts and stale-input failures are explained failure causes rather than additional top-level states. The claim, deadline, and recovery rules below prevent stale work from replacing a terminal outcome.

While the job screen is visible and online, request authorised status every two seconds. Pause polling while the screen is hidden or offline, resume when it returns, and stop after success or failure. Reconnecting reads the existing job; it does not automatically start a new paid request. A status-request failure does not itself mark the underlying job as failed.

Show one toast per continuous import status polling outage. A successful status read allows a future outage to notify again. Keep the last known state and any required status recheck available in the import panel.

Status responses expose only the caller-authorised state, result reference, and safe failure or recovery information. Application job status is authoritative for the interface; queue delivery metadata is not a separate source of user-visible truth.

## Atomic writes and safe repeats

Related database state changes commit together. Shared backend rules prepare the authorised operation; narrow transactional database operations enforce the applicable record and version constraints. Database atomicity does not extend across an OpenAI call, an identity-service action, or a file transfer. Those interactions require their own persisted processing and recovery flows.

| Operation | Approved consistency boundary |
| --- | --- |
| Application decision | Recheck the live administrator session and the pending application. Commit the application decision, current access state, audit event, and applicable applicant-facing rejection reason together. A later submission returns the existing decision. |
| Course publication | Check the current draft revision, lesson review, reviewed assessments, and complete policies before freezing the published version and selecting it for new enrollments. A stale or incomplete publication request does not replace the existing published version. |
| Assessment finalisation | Verify attempt ownership, the applicable reviewed assessment version, and valid complete answers. Persist submitted answers, backend-calculated results, and topic outcomes consistently. Repeated submission uses the attempt identity and preserves the existing authoritative result. |
| Course completion | Evaluate the student's pinned version, stored lesson and assessment evidence, and prerequisite completions. Create the unique verified completion record atomically. The badge is derived from that same record, with no separate award write. |
| Path acceptance | Verify ownership, explicit student acceptance, and a valid revision against the current catalogue before updating the selected accepted revision and its acceptance metadata together. Catalogue conflicts follow the recommendation rules below. |
| Job creation | Persist the application job and enqueue its identifier together. Scope its request key to the owner and operation so a repeated creation request does not create another job. |

Use existing record identities and uniqueness constraints for repeat safety. Introduce request keys where work creation lacks a natural stable operation identity. A conflicting reuse of an identity or request key must not apply different data to the original completed operation.

Database commands check the relevant current record and version. They do not create an independent implementation of grading, completion, publication, or graph rules alongside the shared backend owners. Database operation definitions belong to DATA_MODEL.md; their executable implementation is tracked in [OI-014](../OPEN_ITEMS.md#oi-014).

## Saved-draft revision checks

An authoring job captures the saved draft revision on which its input is based. Before applying generated content, the backend compares that revision with the current saved revision.

- If the revision still matches and validation succeeds, the result can become the editable draft result for professor review.
- If the professor has saved newer work, the late result cannot overwrite it. Report stale input and preserve the current draft; a fresh request uses the current content.
- Failures preserve original files, saved drafts, prior results, and accepted paths. An automatic non-AI retry retains its original input and revision guard; an explicit new authoring request captures the intended current input. Neither can replace a newer version silently.

Published content and historical results retain the version-preservation rules in DATA_MODEL.md. AI processing never publishes a course or accepts a student's path by itself.

## Course authoring and review

The owning professor reviews and corrects the worker's extraction in **Upload and extract text**. **Generate draft** opens a dialog showing the source and any unresolved locations. **Cancel** returns to the review with pending corrections intact. **Confirm and generate** saves pending source corrections and explicitly confirms the resulting extraction revision before the system admits generation. In the first release, a saved lesson or assessment disables generation in the editor and blocks admission on the backend. The professor resolves unsaved lesson or assessment edits before proceeding.

The worker sends the confirmed, validated material and its source references in one paid request for editable course details, text lessons and assessment questions together. Each question includes an answer, an explanation, a topic association, and valid references to the draft lessons. The professor reviews the lessons and the assessment questions and answer keys separately, completes the applicable policies, and explicitly publishes the course. Manual text authoring starts with an editable draft without requiring an imported source. The approval leaves standalone assessment generation from an existing course unspecified. [Approved Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8) · [Extraction review and confirmation](https://github.com/noelorph/eCSkwela/issues/14)

Generation results must match the source and target version, pass their runtime schemas and reference checks, and satisfy the saved-draft revision guard before they are applied. Missing or invented source/lesson references are rejected. Generated lessons and assessments remain unreviewed until the professor confirms each review. Professors author video-course assessments manually. Both the interface and backend refuse AI assessment generation for video courses.

Under the approved Phase 4 scope, a professor can ask free-text questions and follow-ups within an owned text-course draft and reopen its conversation while access remains current. Each proposed edit identifies a target lesson or question and the saved draft revision it was based on. The proposal shows the affected passage and proposed wording. The professor chooses **Apply** or **Dismiss**. **Apply** rechecks current access, ownership, target, revision, and the proposed change before saving only that change under the existing draft and review rules. Stale proposals are refused and preserve newer work. **Dismiss** leaves the draft unchanged.

| Draft change | Review consequence |
| --- | --- |
| Lesson content or its source | Clear the affected course review and assessment reviews that depend on that lesson. |
| Question, option, answer key, explanation, topic association, or lesson reference | Clear the affected assessment review. |
| Prerequisites or completion policy | Clear the affected course/policy review. |
| Assessment passing, attempt, required-status, or feedback policy | Clear the affected assessment/policy review. |

Review confirmations are bound to the reviewed draft/version. Publication rechecks current confirmations and policies; it cannot reuse an invalidated confirmation after a relevant edit. Authorised administrative edits follow the same invalidation rules and do not count as the professor's review.

Publication requires the reviewed course, at least one reviewed assessment, and complete applicable policies. The professor publishes their own course without a separate administrator approval step. Changes to published material use a new version; existing enrollments, attempts, results, and completed-course evidence keep their original versions. Archiving and unpublishing follow DATA_MODEL.md's distinct access and history rules.

### Course editor working copy and preview

The local editor keeps unsaved course, lesson, and assessment changes in browser session storage, scoped to the professor and draft. For a new course, the first **Save draft** creates the database draft. **Preview as student** is private to the owning professor and renders the saved text draft's lessons. Save pending edits before previewing them.

**Save draft** sends course and lesson changes together with assessment additions, edits, and deletions. The database checks ownership and the expected course and assessment revisions before committing the changes and save receipt in one transaction. A stale or failed transaction preserves the saved draft. If the result is uncertain, selecting **Save draft** again resends the same payload and request key to recover the receipt. File uploads follow their separate recovery flow. See [atomic writes and safe repeats](#atomic-writes-and-safe-repeats).

At `dcc23f6`, the save action and migration are uncommitted working-tree files. Hosted and release verification remain pending. See the [save action](../src/features/courses/authoring/actions/save-course-workspace.ts), [workspace save migration](../supabase/migrations/20261207042544_save_course_workspace.sql), and [OI-017](../OPEN_ITEMS.md#oi-017).

## Completion and assessment policies

| Published setting | Approved responsibility |
| --- | --- |
| Required lessons | The professor explicitly selects the required lessons for the course version. Student confirmation of each required lesson supplies its lesson-completion evidence. |
| Required assessments | The professor explicitly selects the assessments required for completion. Each required assessment needs a permitted passing attempt belonging to the student's enrolled version. |
| Passing percentage | The professor supplies the assessment threshold before publication. No universal percentage is inserted. |
| Attempt rule | The professor supplies the permitted attempt limit or explicitly chooses unlimited attempts. No missing value silently means unlimited. |
| Answer-feedback timing | The professor supplies the release rule before publication. The backend controls disclosure of answers and explanations under that published rule. |

These settings are validated, versioned policy payloads and relationships owned by DATA_MODEL.md. They reference only lessons and assessments belonging to the applicable course version. Incomplete or inconsistent policies block publication rather than receiving guessed values. The course-specific inputs are tracked in [OI-011](../OPEN_ITEMS.md#oi-011) and must be supplied before the relevant publication and acceptance milestones.

The backend validates a lesson-confirmation request against the student, enrollment, lesson version, and published policy before recording it. This records a student acknowledgement. Assessment results supply the separately graded readiness evidence; the browser cannot declare an overall course complete or issue its badge.

Grading uses the reviewed answer key and the one-point scoring rules in DATA_MODEL.md. Compare the retained counts with the published passing percentage using exact arithmetic: `100 × correct_count >= passing_percentage × question_count`. A published assessment has a valid nonzero question count. Display rounding never changes this comparison. Finalising the same attempt again preserves its authoritative result; concurrent requests cannot bypass the applicable attempt rule.

For each required assessment, at least one permitted passing attempt in the enrolled version remains qualifying even if a later attempt fails. This eligibility is separate from the most-recent-attempt selection used for new recommendations. Answer keys remain protected; a student-facing question or result response discloses only what the current operation and published feedback rule permit.

## Student learning and verified completion

An approved student can bookmark and enroll in an available course immediately. Neither an unfinished diagnostic nor unmet prerequisites block enrollment, study, or permitted assessment attempts. New enrollment uses the current published version, with the recommendation-version confirmation described below when applicable. An existing enrollment retains its pinned version.

The student studies lessons, records the applicable confirmations, and submits complete assessment answers. The shared backend grades against the exact assessment version and preserves the answers, results, and topic evidence. Required prerequisite course completions count across later revisions, under DATA_MODEL.md.

When completion is checked, the learning-records backend reads the stored lesson confirmations, qualifying assessment passes, and prerequisite completions. If a condition is missing, explain it and preserve already-earned results. If all published conditions are satisfied, create or return the unique verified student/course completion atomically. The badge is the read-only projection of that record. Dashboards, progress views, professor-owned course views, and every saved path read the same authorised learning records.

Path acceptance, replacement, hiding, or administrative archiving does not change the underlying enrollment, progress, result, completion, or badge. Professor progress access is restricted to their own courses and the information needed to monitor those enrollments.

## Private video lessons

Video lessons use private MP4 uploads capped at 25 MiB per video (26,214,400 bytes), separate from the document-import limit. Use the browser's native video player and authenticated Next.js file requests. Support authorised range requests for playback and seeking; every new transfer follows the live-session and current-access boundary above. The implementation must verify media type, actual size, playback, and seeking with the reference browsers and prepared sample files.

Each lesson associates its video with captions, a descriptive transcript, and the necessary description of visual information. Native caption tracks use browser-supported caption files, with protected access; transcripts use the approved safe text-rendering rules. Review the content and keyboard/player behaviour against the [W3C media guidance](https://www.w3.org/WAI/media/av/). A player choice alone does not establish accessibility conformance.

Private file metadata records the video and caption objects and their lesson associations. Access to a published lesson grants only its authorised media references, not unrelated original imports. Storage and transfer usage must fit available free allocations; [OI-006](../OPEN_ITEMS.md#oi-006) governs any additional paid service before cost is incurred. Video assessment authoring remains manual.

## Recommendation evidence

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

## Learning-path graph contract, version 1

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

A student can ask **Why this course?** and free-text follow-ups about the displayed path revision. The assistant uses that revision's graph, explanation, and authorised evidence. Reopening an owned path restores its scoped conversation subject to current access. The student context and replies exclude protected assessment keys and other students' evidence. A different focus can lead to a new validated preview. Saving a preference and accepting a path revision are separate explicit student choices. [Approved Phase 4 scope](https://github.com/noelorph/eCSkwela/issues/8)

Before a new enrollment, compare the current published version with the recommended version. If they differ, explain the change and require student confirmation before enrolling into the current published version, or allow the student to request an updated recommendation. Existing enrollments retain their pinned versions. Version confirmation does not add a prerequisite or diagnostic gate to enrollment, study, or assessment attempts; unmet prerequisites remain conditions for course completion.

## Import limits and extraction review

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

Show the extracted material in source order on one scrolling page, grouped by PDF page, PPTX slide, or available DOCX section. Let the owning professor inspect the private original and open a referenced PDF page. Show unreadable-content warnings and let the professor supply missing text or explain a figure at its location. Identify professor-supplied material separately from native extraction or OCR.

The professor can confirm a partially readable extraction with gaps after the dialog identifies the unresolved locations. Generation uses only the confirmed material and its references. If extraction produces no usable content, preserve the original and explain how to provide a readable replacement or author the course manually. Record the review revision, confirming professor, and time. Saving a subsequent correction clears confirmation. The generated lessons and assessment answer keys still require their own reviews before publication.

## Worker separation and CPU limits

| Logical work lane | Work | Approved concurrency |
| --- | --- | --- |
| Recommendations | Personalised path generation and validation before preview. | One independently scheduled recommendation slot. |
| Authoring | Imports, conversion, OCR, course drafting, and assessment drafting. | One authoring slot; at most one CPU-heavy authoring/OCR job at a time. |

CPU-heavy execution must be isolated from recommendation scheduling so that a long import does not occupy the recommendation slot. This is separation within the approved Node.js/TypeScript worker arrangement, not an additional hosted service. OCR-library parallelism must also respect the CPU limit. Actual thermal behaviour and latency require measurement on the reference machine.

Extraction admission allows at most one non-expired queued or running extraction job per professor and two project-wide. An automatic transient extraction retry keeps the original job and time budgets and rejoins at the queue tail. These admission limits govern extraction. Phase 4 owns AI scheduling. [Source and verification status](../OPEN_ITEMS.md#oi-019)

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

## Timing boundaries

| Job kind | Approved deadline |
| --- | --- |
| Recommendation | Acknowledge within one second, target a validated result within thirty seconds at p95, and provide the required failure/retry state at sixty seconds without a usable result, following NFR-PERF-02. Queue waiting and validation are included. |
| Extraction/OCR | At most five minutes of cumulative active extraction/OCR work per job, including any permitted retry. |
| AI course or assessment authoring | At most two minutes of active AI authoring work per job. |
| Every authoring job | Finish or fail within ten minutes of durable acceptance, including queue waiting and active processing. The shorter applicable active-time bound still applies. |

Persist the acceptance time, total deadline, active-time consumption, and execution timing needed to enforce these bounds across claims and restarts. Retries do not reset the clocks. Do not begin expired work or commit a usable result after its deadline. Cancellation of an external request is best effort and does not prove that it was unbilled; uncertain charges retain their reservations.

An acknowledgement means the job was accepted, not that generation succeeded. Existing saved paths and learning records remain available when processing fails or times out. Performance targets remain unverified until measured under a documented workload.

## AI request bounds

Use Standard text requests with the selected `gpt-6-luna` model and `low` reasoning effort. The [model documentation](https://developers.openai.com/api/docs/models/gpt-6-luna) describes the supported effort setting; these prototype bounds are application choices, not the model's full context limits.

| Workflow | Maximum complete input | Maximum output |
| --- | ---: | ---: |
| Recommendations | 24,000 tokens | 6,000 tokens |
| Combined text-course lesson and assessment drafting | 48,000 tokens | 12,000 tokens |

Input counting includes instructions, source or evidence context, catalogue data, schemas, and request-structure overhead. Count the exact prepared request using a verified Responses-compatible method; [OpenAI documents input-token counting](https://developers.openai.com/api/docs/guides/token-counting) for this purpose. Do not substitute an unchecked character-to-token estimate or add hidden context after counting. The output cap includes visible output and non-visible generated tokens, including reasoning, as described in the [Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create).

Refuse an over-limit request with an explained input error before paid generation. Do not silently truncate a source, drop required prerequisite context, or split it into additional paid calls. If a response reaches its output limit or is otherwise incomplete, preserve saved work and report a failure; no automatic paid continuation or repair call is authorised. Quality and latency evidence is tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

## OpenAI spending and test arrangement

The provider, model, and dated pricing baseline are in TECH_STACK.md. The $5 total allocation covers testing and demonstration combined. Budget reservations and actual or unresolved paid-call records are part of DATA_MODEL.md. The approved conversation scope leaves which follow-up turns incur paid calls open. [OI-021](../OPEN_ITEMS.md#oi-021) must be implemented before any paid AI request, including paid follow-ups. Each job permits one paid attempt.

| Purpose | Approved USD ceiling or held amount | Release rule |
| --- | ---: | --- |
| Live testing and rehearsals | $2.00 | Cumulative ceiling for controlled live verification in the test phase. |
| Demonstration | $0.50 | Reserved for the demonstration phase. |
| Contingency | $0.50 | Held back until the project owner approves its release. |
| Unallocated | $2.00 | Unavailable for paid work until the project owner approves an allocation. |
| Total | $5.00 | One allocation across testing and demonstration. |

The approved test and demonstration ceilings total $2.50. The remaining $2.50 is held as contingency and unallocated funds. Spend only what the approved verification and demonstration require. Keep the real ledger in its test phase throughout the [issue #21 live verification](https://github.com/noelorph/eCSkwela/issues/21). Any later release reallocates funds within the existing $5. The project owner controls the spending phase and allocations. Bind each call to its applicable phase using trusted server configuration independent of browser input. Reconcile usage already attributable to this allocation before enabling new paid work.

Routine automated tests in `eCSkwela-test` use mocked AI responses. Controlled live checks must run through `eCSkwela` and provide successful integration evidence for each AI workflow before the relevant acceptance claim; their execution is tracked in OPEN_ITEMS.md. One authoritative real-spending ledger in `eCSkwela` covers those checks and the demonstration. Test fixture budgets do not authorise paid requests, and test resets or reseeding must not erase the real ledger. Mocked responses, replays, and live evidence remain clearly labelled.

Before each paid attempt, atomically reserve its maximum estimated billable cost against the applicable released phase ceiling and the governing allocation, including other outstanding reservations. Refuse work that would exceed either limit. Record actual usage and the pricing basis, reconcile the charge, and release only the unused reservation. If a charge is uncertain, retain its reservation until resolved; an uncertain outcome is not permission for a free retry. Every additional paid attempt requires its own recorded reservation.

Before dispatch, bind the complete prepared request, token count, output cap, model/options, and current applicable pricing to its reservation. Use exact USD arithmetic and round reservations conservatively; the estimate covers the full counted input and maximum billed output at the applicable rates, including cache-write or other applicable pricing rather than assuming a cache discount. Do not send the paid request if its price basis or remaining allowance cannot be established. Release unused funds only after the actual charge is known. Reasoning tokens already included in billed output are not added a second time.

Paid requests follow the one-attempt-per-job rule above; automatic paid retries are disabled. Record actual or unresolved usage separately from user-visible job success, including failed and timed-out calls that may have incurred cost. Existing saved records remain available after a budget refusal. Implementation and provider-usage evidence are tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md); the approved control design alone does not establish enforcement.

## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. The approved workflows and contracts above remain their technical definitions. This documentation edit does not establish runtime correctness, current live pricing, or acceptance success.
