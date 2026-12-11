# eCSkwela

## What This Is

eCSkwela is an AI-assisted supplementary learning platform for computer science students at one university. It aims to explain specialisation and course sequences using interests, self-reported skills, diagnostic results, and internal course performance so students can review and adopt paths, study published courses, and retain progress and completion badges.

Phase 1 closed after owner review and isolated verification of the account workflows. The owner approved the Phase 2 authoring and learning implementation, with manual checks still open. Phase 3 private media and document processing are implemented in the checkout. Its review fixes and reference verification remain pending. Phase 4 planning and independent fixture work can begin. [Roadmap progress](ROADMAP.md#progress) · [Open items](../OPEN_ITEMS.md)

## Core Value

Students can review and adopt explained, prerequisite-aware supplementary learning paths grounded in their interests, distinct claimed skills, assessed evidence, and real published courses.

## Requirements

### Recorded verification

- Foundation and access passed isolated hosted and Chromium checks and received owner approval. [Phase 1 verification](phases/01-foundation-and-access/01-VERIFICATION.md)
- Authoring, assessments, enrollment, progress and badges passed the Phase 2 fixture journeys. [Phase 2 verification](phases/02-authoring-and-learning/02-VERIFICATION.md)
- Private media, import formats, source review and worker recovery have recorded Phase 3 fixture evidence. [Phase 3 verification](phases/03-files-and-processing/03-07-SUMMARY.md)

### Active

- [ ] Secure applications, administrator approval, identity/recovery/MFA, current access, and permitted profiles — FR-AUTH-01–06, FR-ROLE-01–04.
- [ ] Distinct interests/claims/evidence and a shared reviewed diagnostic with retakes before recommendations — FR-PROFILE-01–02, FR-DIAG-01–03.
- [ ] Reviewed professor-owned text/video courses, supported document imports/OCR, AI drafts, policies, and immutable publication versions — FR-COURSE-01–07, FR-ASSESS-01–04.
- [ ] Immediate enrollment, bookmarks, authoritative grading/completion, consistent progress, and derived badges — FR-LEARN-01–06.
- [ ] Grounded and validated explained paths with explicit acceptance, equivalent diagram/list views, revisions, deletion, and reasoned moderation — FR-PATH-01–08.
- [ ] Twelve usable sample paths, honest evidence labels, security, performance/budget, accessibility/mobile usability, shared rules, critical checks, and recovery — FR-DEMO-01–02 and all 14 NFRs.

All 56 formal requirements remain unchecked/Pending in [REQUIREMENTS.md](REQUIREMENTS.md). Full statements, GIVEN/WHEN/THEN criteria, and verification obligations remain authoritative in [source requirements](../docs/REQUIREMENTS.md) and [staged requirements](intel/requirements.md); the grouped entries above do not replace them.

### Out of Scope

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

Claims of practical programming proficiency beyond the diagnostic/assessment evidence are also outside the stated evidence scope. Post-evaluation retention/erasure and production operations remain deferred under [OI-032](../OPEN_ITEMS.md#oi-032) and [OI-033](../OPEN_ITEMS.md#oi-033), without a promise of a future production release.

## Context

The approved ingest covers 22 sources: ten ADRs, three specifications, two product documents, and seven supporting documents. [SYNTHESIS.md](intel/SYNTHESIS.md) records the input audit, zero substantive blockers/warnings, and three informational findings. Document navigation cycles are informational; the retained DFS witnesses are not a seeded course-prerequisite graph.

The prototype covers Software Engineering, Artificial Intelligence, Machine Learning, Mobile Development, UI/UX Design, Web Development, Data Science, Cloud Computing, Game Development, Cybersecurity, Human-computer Interaction, and Theory of Computation. Each needs a small usable path, not a comprehensive professional curriculum. All 23 source user stories, three role definitions, 17 supplementary product-context entries, 46 technical constraints, and 69 supporting context topics remain linked through [requirements](REQUIREMENTS.md), [constraints](intel/constraints.md), and [context](intel/context.md).

[GOALS.md](../GOALS.md) and [docs/REQUIREMENTS.md](../docs/REQUIREMENTS.md) own outcomes and acceptance. [ARCHITECTURE.md](../ARCHITECTURE.md) owns rule boundaries; [DATA_MODEL.md](../docs/DATA_MODEL.md) owns records/retention; [SYSTEM_DESIGN.md](../docs/SYSTEM_DESIGN.md) owns workflows and limits; [TECH_STACK.md](../docs/TECH_STACK.md) owns selections and dated observations. [OPEN_ITEMS.md](../OPEN_ITEMS.md) remains the sole authoritative outstanding-work status register. The source [ROADMAP.md](../ROADMAP.md) is provisional, at risk, and unverified; this planning roadmap maps its five delivery boundaries without converting dates to guarantees.

## Constraints

- **Runtime and boundaries:** Local Next.js/React/TypeScript application with a modular shared backend and a separate Node.js 24/TypeScript worker in one repository; npm 11. Supabase supplies hosted Postgres, Auth, private Storage, and Queues. No local Supabase/Docker stack or assumed production deployment.
- **Approved integrations:** Preserve the selected Supabase SSR/server/data-library responsibilities, Zod, officeParser/Tesseract.js, Markdown editor/preview and safe rendering, OpenAI TypeScript SDK/Responses with the selected gpt-6-luna low-effort request bounds, React Flow/Dagre, and Vitest/Playwright/axe. Selection does not establish installation, compatibility, current pricing, or successful operation; detailed owners remain authoritative.
- **Environment isolation:** Development/demo use hosted eCSkwela; migration, permission, and integration tests use hosted eCSkwela-test with separate credentials, Auth/data/Storage/Queues, and labelled fixtures. Preserve the real ledger and demonstration records. Connectivity, versions, billing/free capacity, and reproducibility need evidence.
- **Timeline:** The original finish and demonstration targets were November 26 and 27, 2026. Integrated rehearsal and acceptance remain open. See the [root roadmap](../ROADMAP.md) and [release evidence](../OPEN_ITEMS.md#oi-022).
- **Budget:** One shared $5 OpenAI allocation: $0.50 live testing/rehearsals, $0.50 demonstration reserved, $0.50 contingency held, and $3.50 unallocated held. The $4 held is unavailable without the recorded owner release. [OI-021](../OPEN_ITEMS.md#oi-021) must be implemented before any paid generation, with current pricing, complete-request counts, exact conservative reservations, one paid attempt/job, and actual/unresolved reconciliation. Routine isolated tests use mocks; additional service costs require the conditional [OI-006](../OPEN_ITEMS.md#oi-006) decision.
- **Human decisions:** Professor review and complete version-specific policies precede publication; AI cannot grant roles, publish, grade authoritatively, complete courses, or award badges. Students explicitly accept paths and replacements. No invented readiness thresholds, rubric, sender/recovery provider, passing/attempt defaults, or measurement conditions.
- **Learning evidence and history:** Official university grades/credits are excluded. Any completed diagnostic score permits recommendations; diagnostic/prerequisite gaps cannot block enrollment, study, or permitted attempts. Completion depends on authoritative pinned-version evidence and prerequisite completions. Preserve versions, attempts, achievements, and one derived badge across retakes, revisions, path deletion, and moderation.
- **Security and recovery:** Fresh current-access/live-session checks at every protected server/data/file operation; administrator TOTP MFA, private assets, safe untrusted content, minimum disclosure, transactional repeats, version guards, bounded worker claims/deadlines, and conservative uncertain-charge handling apply when each feature first appears.
- **Source limits:** Retain all import/OCR/media, graph/evidence, timing, request/token, retry, and storage contracts in [staged constraints](intel/constraints.md) and their owning source sections; no limit is relaxed by this roadmap.
- **Evidence and governance:** Read all four [project standards](../AGENTS.md#project-standards-always-read); read relevant installed Next.js guides before code. Source documentation remains read-only without explicit documentation approval. Technical completion, demonstration readiness, and educational evaluation require separate actual evidence; sample role actions and faculty attendance cannot establish independent catalogue validation.

## Key Decisions

<decisions>

All ten choices below are **locked** and remain **Accepted**. Accepted means approved architecture; implementation, runtime verification, and outcomes remain unverified. Full decision context and rationale stay in each ADR and [staged decisions](intel/decisions.md).

- **ADR-001 — Locked:** Use Next.js for the presentation and a modular TypeScript backend in one application. Business components retain explicit rule ownership; the separate processing worker is covered by ADR-002. [Use a Next.js modular monolith](../docs/adr/ADR-001-nextjs-modular-monolith.md#decision).

- **ADR-002 — Locked:** Run a separate Node.js/TypeScript worker from the same repository, using persisted application jobs and Supabase Queues. The worker imports shared backend rules and separates recommendation scheduling from CPU-heavy authoring. [Run processing in a separate queued worker](../docs/adr/ADR-002-separate-queued-worker.md#decision).

- **ADR-003 — Locked:** Use Supabase Postgres, Auth, private Storage, and Queues as the managed data platform. Application approval and business permissions remain application responsibilities. [Use Supabase as the managed data platform](../docs/adr/ADR-003-supabase-managed-platform.md#decision).

- **ADR-004 — Locked:** Maintain exactly one application profile per eCSkwela Supabase Auth identity, linked by the Auth user's UUID. Keep application history and current protected access state separate from that profile. [Keep one application profile per Auth identity](../docs/adr/ADR-004-one-profile-per-auth-identity.md#decision).

- **ADR-005 — Locked:** Preserve published course and assessment versions. Enrollment pins the applicable published course version; later publication creates another version for new enrollments. [Preserve immutable published course versions](../docs/adr/ADR-005-immutable-published-course-versions.md#decision).

- **ADR-006 — Locked:** Represent a badge as a read-only projection of the unique verified course-completion record. The learning-records component owns completion; there is no independent badge-award write. [Derive badges from verified completion](../docs/adr/ADR-006-completion-derived-badges.md#decision).

- **ADR-007 — Locked:** Store path nodes and prerequisite edges relationally as the canonical graph. Serialise the same immutable revision into the versioned JSON contract; retain its explanation and evidence metadata with it. [Store canonical path graphs relationally](../docs/adr/ADR-007-canonical-relational-path-graphs.md#decision).

- **ADR-008 — Locked:** Verify the user credential and check current application access and live Auth session validity for every protected user operation. Apply the same boundary across server, database, and private-file access, with administrator MFA where required. [Check current access on every protected operation](../docs/adr/ADR-008-check-current-access-per-operation.md#decision).

- **ADR-009 — Locked:** Keep one authoritative real-spending ledger in eCSkwela. All paid attempts use its released phase ceilings and reservations; routine isolated tests use clearly labelled mocked responses. [Use one authoritative AI spending ledger](../docs/adr/ADR-009-shared-ai-spending-ledger.md#decision).

- **ADR-010 — Locked:** Use the existing hosted eCSkwela-test project for isolated migration, permission, and integration tests. Keep development and demonstration in eCSkwela, with distinct configuration, credentials, and fixtures. [Use an isolated hosted test project](../docs/adr/ADR-010-hosted-isolated-test-project.md#decision).

</decisions>

## Evolution

After each phase, update planning requirements only from recorded implementation and verification evidence; preserve source ownership and documentation approval rules. Revisit project scope and decisions at phase/milestone transitions without inferring academic acceptance or changing locked ADRs.

---
*Last updated 2026-11-26 after reviewing the Phase 1–3 evidence and the paused implementation review.*
