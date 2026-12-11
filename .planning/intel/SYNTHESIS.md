# Ingest synthesis — new-mode bootstrap complete

Mode: new (resumed unfinished bootstrap). The user explicitly selected routing choice 1, Create planning setup, on 2026-11-17 after reviewing the completed synthesis and conflict report. The four approved planning files now exist; the original staging-only directory was not treated as an existing scaffold to merge.

This synthesis and its source hashes record the November 17, 2026 ingestion. By the `17f8908` checkout audit, 11 of the 22 source files had changed. The staged November 26 demonstration target predates the November 27 target recorded in the owning requirements. Link destinations in the requirements, context, and constraint excerpts were later rebased from their attributed documents. Use the owning documents for current scope and constraints and the project state and open-items register for delivery evidence. [Owning requirements](../../docs/REQUIREMENTS.md) · [Project state](../STATE.md) · [Open items](../../OPEN_ITEMS.md)

## Inputs and freshness

- Approved set: 22 documents; ADR 10, SPEC 3, PRD 2, DOC 7, UNKNOWN 0.
- All 22 unique, in-repository sources exist; the approved set completely covers docs/**/*.md plus ARCHITECTURE.md, GOALS.md, OPEN_ITEMS.md, and root ROADMAP.md. README.md and AGENTS.md are not additional ingestion inputs.
- All current titles, classifications, Accepted statuses, summaries/scopes, and deduplicated reference sets were revalidated. No classification changes were needed. Eight ordered-link differences are repetitions, not missing references. All local link targets and 109 Markdown-anchor occurrences resolve.
- No source differs from Git HEAD. Previous classifications do not contain content hashes, so historical byte equality cannot be proved from those artifacts. [input-audit.json](input-audit.json) records current source SHA-256 values and coverage for the next resume.
- Each source was extracted once from a unique-path cache. Navigation analysis traversed metadata with visited/three-color state; it did not recursively resynthesize content. [reference-cycles.json](reference-cycles.json) retains 42 DFS witnesses affecting 20 documents as INFO under the user's explicit policy. These are not an exhaustive cycle enumeration or a course-prerequisite graph.

## Extraction inventory

- Locked decisions: 10 separate entries in [decisions.md](decisions.md), preserving every ADR's Decision section and source.
- Requirements: 73 entries in [requirements.md](requirements.md): 56 formal requirements (42 FR, 14 NFR) plus 17 product-context entries from GOALS.md and REQUIREMENTS.md. Every original formal description, verification method, and GIVEN/WHEN/THEN acceptance criterion is preserved. The product context retains all 23 user stories, three role definitions, twelve specialisations, scope, outcomes, completion/evidence rules, and non-goals; supplemental entries do not invent criteria.
- Constraints: 46 owning-section entries in [constraints.md](constraints.md): {'protocol': 19, 'nfr': 11, 'schema': 11, 'api-contract': 5}. Nested tables and sections preserve exact schema records, workflow/graph contracts, validation, limits, timing, version guards, retention and spending rules.
- Context: 69 attributed topics in [context.md](context.md) from seven DOC sources, including all 33 OPEN_ITEMS entries with status, responsibility and affected milestone, provisional root milestones, approved technologies and dated observations, and all four standards.
- Quoted content is wrapped as data with unique markers and each excerpt identifies its original source.

Formal requirement IDs: FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-04, FR-AUTH-05, FR-AUTH-06, FR-ROLE-01, FR-ROLE-02, FR-ROLE-03, FR-ROLE-04, FR-PROFILE-01, FR-PROFILE-02, FR-DIAG-01, FR-DIAG-02, FR-DIAG-03, FR-COURSE-01, FR-COURSE-02, FR-COURSE-03, FR-COURSE-04, FR-COURSE-05, FR-COURSE-06, FR-COURSE-07, FR-ASSESS-01, FR-ASSESS-02, FR-ASSESS-03, FR-ASSESS-04, FR-LEARN-01, FR-LEARN-02, FR-LEARN-03, FR-LEARN-04, FR-LEARN-05, FR-LEARN-06, FR-PATH-01, FR-PATH-02, FR-PATH-03, FR-PATH-04, FR-PATH-05, FR-PATH-06, FR-PATH-07, FR-PATH-08, FR-DEMO-01, FR-DEMO-02, NFR-SEC-01, NFR-SEC-02, NFR-SEC-03, NFR-SEC-04, NFR-SEC-05, NFR-PERF-01, NFR-PERF-02, NFR-PERF-03, NFR-PERF-04, NFR-UX-01, NFR-UX-02, NFR-MAINT-01, NFR-MAINT-02, NFR-MAINT-03.

Product-context entry IDs: REQ-goals-project-purpose, REQ-goals-desired-outcomes, REQ-goals-success-conditions, REQ-goals-scope, REQ-goals-non-goals, REQ-goals-technical-and-operational-constraints, REQ-goals-security-reliability-and-recovery-expectations, REQ-goals-open-items, REQ-product-scope-and-constraints, REQ-product-supported-specialisations, REQ-product-terms-and-verification, REQ-product-user-roles, REQ-product-user-stories, REQ-product-acceptance-evidence, REQ-product-approved-prototype-specifications, REQ-product-open-items, REQ-product-out-of-scope.

Locked ADR sources:
- docs/adr/ADR-001-nextjs-modular-monolith.md
- docs/adr/ADR-002-separate-queued-worker.md
- docs/adr/ADR-003-supabase-managed-platform.md
- docs/adr/ADR-004-one-profile-per-auth-identity.md
- docs/adr/ADR-005-immutable-published-course-versions.md
- docs/adr/ADR-006-completion-derived-badges.md
- docs/adr/ADR-007-canonical-relational-path-graphs.md
- docs/adr/ADR-008-check-current-access-per-operation.md
- docs/adr/ADR-009-shared-ai-spending-ledger.md
- docs/adr/ADR-010-hosted-isolated-test-project.md

## Substantive conflict checks

1. Locked-vs-locked: reviewed all 45 ADR pairs, with special attention to overlapping responsibilities. ADR-001's application modular monolith and ADR-002's separate worker explicitly coexist in one repository. ADR-003's managed platform does not remove application rule ownership. ADR-004's single profile is separate from current access and role history. ADR-005's version immutability allows availability changes; ADR-006's unique derived badge agrees with preserved completions; ADR-007 permits JSON serialisation without a second editable graph. ADR-008's fresh access checks apply to every user operation. ADR-009's one real spending ledger and ADR-010's isolated hosted tests explicitly share the same allocation. No contradictory locked decision found.
2. PRD acceptance overlap: compared GOALS.md outcomes/success conditions/scope/non-goals against all 56 requirements and evidence clauses in docs/REQUIREMENTS.md. Both require twelve usable paths, supplementary learning without official grades/credits, diagnostic completion at any score before recommendations, immediate enrollment/study, explicit path acceptance, history preservation, professor publication/review, actual evaluation evidence, November 26 demonstration, and the shared $5 cap. Goals delegate detailed criteria rather than offering competing acceptance variants. No variant was discarded or combined.
3. SPEC-vs-ADR: checked ARCHITECTURE.md, DATA_MODEL.md and SYSTEM_DESIGN.md against each locked ADR. Shared backend owners, separate scheduled worker lanes, protected Auth/profile/current-session boundaries, immutable versions, completion projections, relational graph canonicality, shared budget and isolated hosted verification agree. Course results use their pinned versions; live availability is separate. No SPEC override of a locked decision found.
4. Cross-contract and lower-precedence checks: record/catalogue relationships and graph JSON/evidence refs agree; prerequisites govern completion rather than enrollment; most-recent completed evidence for recommendations does not erase prior passing evidence for completion. Job states, claims/retries/deadlines and one paid attempt per job agree across records/workflows. The $0.50 testing + $0.50 demonstration ceilings with $4 held agree with the governing $5 cap. The 10 MiB document limit and separate 25 MiB video limit are different scopes. TECH_STACK and standards support these contracts; none assert a contradictory alternative requiring precedence resolution.
5. Actual dependencies: all local files and anchors resolve; no impossible prerequisite loop or missing defining source was identified. Source requirements demand course-graph cycle rejection but contain no actual seeded course dependency graph to verify. Course publication depends on reviewed lessons, assessments and supplied policies; manual authoring can precede file/AI support. AI authoring depends on extraction confirmation and worker support; paid generation depends on enforced reservations/current price basis; path acceptance depends on validated current catalogue context and student choice. Root milestone ordering permits these dependencies and explicitly allows independent work. These are planning dependencies, not completed implementation.
6. Status/milestone reconciliation: OPEN_ITEMS.md remains the sole status register. Early OI-001/002 readiness/rubric and OI-007/008 participation arrangements are preserved. OI-003/004 gate affected authentication completion; OI-009–012 gate relevant content/publication and acceptance; OI-005 gates measurements; OI-021 gates any paid generation; verification remains pending. Conditional OI-006 is not permission for extra cost. Deferred OI-032/033 do not block the prototype. Root ROADMAP.md remains provisional, at risk and unverified. No missing evidence is promoted to a pass.
7. Classification/precedence: no UNKNOWN source, duplicate source, or precedence override exists. Applied ADR > SPEC > PRD > DOC; no substantive contradiction required auto-resolution. Merge-only comparisons are inapplicable because no prior planning scaffold exists.

## Route-ready project fields

- Name: eCSkwela (docs/REQUIREMENTS.md).
- Core value: explained, prerequisite-aware supplementary learning paths grounded in students' interests, distinct claimed skills, diagnostic/course evidence, and real published courses; students review and adopt recommendations (GOALS.md; docs/REQUIREMENTS.md).
- Success: technical acceptance of the stated criteria and twelve working paths, reproducible role journeys, separate demonstration readiness, and educational findings limited to actual evidence. Target November 26, 2026; root finish target November 25 remains provisional (GOALS.md; ROADMAP.md).
- Runtime: Next.js/React/TypeScript application and separate Node.js 24/TypeScript worker locally, npm 11, hosted Supabase and live OpenAI, hosted isolated eCSkwela-test; no local Supabase/Docker or production deployment commitment (docs/TECH_STACK.md; ADR-001/002/003/010).
- Constraints/non-goals: preserved in requirements/context/constraints; $5 governing allocation with phase holds, source-specific import/media/AI bounds, explicit professor/student decisions, protected history and access. No universal readiness threshold or passing/attempt defaults; no unapproved service costs (GOALS.md; SYSTEM_DESIGN.md; OPEN_ITEMS.md).
- Missing product decisions remain explicit OPEN_ITEMS dependencies. No additional project-identity/runtime field is absent. Research rubric/measurement conditions are not inferred by ingestion.

## Conflict gate and next action

BLOCKERS: 0. Competing acceptance variants/WARNINGS: 0. Auto-resolved substantive conflicts: 0. Informational findings: 3. Full report: [INGEST-CONFLICTS.md](../INGEST-CONFLICTS.md).

STATUS: NEW-MODE BOOTSTRAP COMPLETE. Routing approval was received before generation. Created [PROJECT.md](../PROJECT.md), [REQUIREMENTS.md](../REQUIREMENTS.md), [ROADMAP.md](../ROADMAP.md), and [STATE.md](../STATE.md). The roadmap has five phases and maps all 56 formal requirements exactly once; all remain Pending. Ten ADRs are explicitly locked in PROJECT.md. STATE.md starts at Phase 1, Ready to plan, with zero completed phases/plans. No feature specification, implementation plan, or product acceptance claim was created. Next workflow: `$gsd-plan-phase 1`.

Source documentation and unrelated local changes are preserved. Implementation, hosted connectivity/current pricing, actual content graph fixtures, automated application tests, faculty review, and student usability were not verified by this document-ingestion run.
