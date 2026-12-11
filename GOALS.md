# Project goals: eCSkwela

## Project purpose

eCSkwela helps computer science students explore specialisations through supplementary courses and explained learning-path recommendations. It connects students' interests and assessed topic readiness to courses they can study, complete, and track in the system.

Learning performance comes from eCSkwela diagnostics and course assessments. Self-reported skills remain distinguishable from assessment evidence. Demonstrated skills mean topic readiness supported by those results; practical programming proficiency is not established by multiple-choice and true/false answers alone.

The detailed user stories, functional requirements, quality requirements, and pass/fail criteria are in [REQUIREMENTS.md](docs/REQUIREMENTS.md).

## Desired outcomes

- Students understand why a specialisation and course sequence fit their interests and current readiness.
- Students can identify foundation topics and support needs from their results, including when evidence is missing.
- Recommendations lead to actual published courses with understandable prerequisites and progress records.
- Students control which recommendations they accept and retain their course achievements when their plans change.
- Professors can provide reviewed supplementary material and assessments, including material adapted from official-subject lessons.
- Administrators can manage access and moderate content without erasing learning history or silently replacing student choices.
- The project provides evidence about software correctness, recommendation relevance and sequencing, usability, and the faculty feedback actually obtained.

## Success conditions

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
| Delivery constraints | A reproducible prototype is prepared for demonstration, with total OpenAI testing and demonstration spend within $5. The original target was November 27, 2026. |

### Meaning of completion

Technical completion means the prototype satisfies the applicable acceptance criteria, including supported imports and all twelve example paths, and has no known critical defect blocking authorisation, scoring, data preservation, or the agreed journeys.

Demonstration readiness means the role workflows and prepared content are reproducible and the capabilities and limitations can be explained. Test accounts and sample material are clearly identified.

Educational evaluation is complete only for activities supported by collected evidence. Faculty attendance alone does not validate the whole catalogue, and test accounts do not replace real student usability participants. An unmet acceptance target or an unperformed evaluation activity cannot be counted as passed.

## Scope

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

## Non-goals

- Production deployment, operational service guarantees, and scalability engineering for this release.
- Official university grade processing, student-information-system integration, academic credit awards, or changes to official enrollment.
- Comprehensive professional curricula for all twelve areas.
- Proof of reduced course shifting, employment outcomes, or practical proficiency beyond the evidence collected by the prototype.
- Real-time labour-market analysis or custom model training and fine-tuning.
- Autonomous academic approval, course publication, or authoritative grading by an LLM.
- AI-generated assessments for video courses, essay grading, executable coding assessments, or examination proctoring.
- Legacy DOC and PPT imports or manual graph node-and-edge editing.
- Completion certificates. The agreed reward is an eCSkwela badge.

## Technical and operational constraints

- The original demonstration target was November 27, 2026.
- OpenAI testing and demonstration usage has a $5 total allocation, including a portion reserved for the demonstration.
- OpenAI is the agreed AI provider. The prototype architecture, stack, initial model, extraction/OCR and diagram tools, and local-application/worker with hosted-services arrangement are approved in [ARCHITECTURE.md](ARCHITECTURE.md) and [TECH_STACK.md](docs/TECH_STACK.md).
- Approved workflow contracts and limits belong in [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md); records, archived-course access, and prototype retention belong in [DATA_MODEL.md](docs/DATA_MODEL.md). Their approved status does not establish implementation or verification.
- Spending controls are approved in [SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement); enforcement and live cost evidence remain tracked in [OPEN_ITEMS.md](OPEN_ITEMS.md). Additional paid services require a project-owner decision before costs are incurred.
- Courses provide supplementary learning, including lessons adapted from official university subjects, and award no university academic credits.
- Learning performance uses internal diagnostic and course results, excluding official university grades.
- Course publication depends on professor review and a reviewed assessment. Administrators retain moderation responsibility without a separate publication-approval step.
- Deployment and production-scale capacity commitments are deferred.

## Security, reliability, and recovery expectations

Access to profiles, course drafts, assessment keys, student results, files, and administrative actions follows role and ownership boundaries. Administrator access requires MFA. Credentials and private content remain protected, and AI workflows receive only the information necessary for their task.

Grades, prerequisite fulfilment, completion, and badges depend on authoritative application rules. AI output cannot grant access, publish material, change those records, or bypass review. Administrative actions remain traceable.

Saved drafts and learning records remain available after the specified processing failures and retries. Course revisions preserve the versions associated with existing results. Diagnostic retakes, path deletion, and moderation preserve required history, and repeated completion requests retain one badge per student per course.

Long-running processing has understandable status and recoverable failure states. Demonstration readiness includes reproducible sample data and recovery preparation. No production uptime, backup-frequency, RPO, or RTO guarantee has been agreed.

## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. Readiness/evaluation decisions and faculty/student arrangements need early attention; each item gates its own milestone rather than all development. Approved prototype retention is defined in [DATA_MODEL.md](docs/DATA_MODEL.md#deletion-and-retention-during-the-prototype); post-evaluation retention remains deferred under [OI-032](OPEN_ITEMS.md#oi-032).
