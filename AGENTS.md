<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project overview

eCSkwela is an AI-assisted platform designed to help computer science students explore specialisations through personalised learning paths based on their interests, diagnostic results, and course performance. It aims to explain each recommended course sequence and its prerequisites so students can review and adopt a path, study supplementary courses, and track their progress.

## Project objective

Develop and evaluate an AI-assisted system that recommends personalised computer science specialisation learning paths using students' interests, demonstrated skills, and learning performance, with explanations and prerequisite-aware course sequences that students can review and adopt.

## Project standards (always read)

Read all four standards at the start of every task. Follow them while planning, making changes, reviewing work, and preparing commits.

### TypeScript guidelines

[TYPESCRIPT.md](docs/standards/TYPESCRIPT.md) defines compiler settings, imports, type conventions, runtime validation, and examples for the application and worker.

### Coding standards

[CODING_STANDARDS.md](docs/standards/CODING_STANDARDS.md) covers naming, module responsibilities, readability, error handling, access boundaries, accessibility, and maintainability.

### Testing standards

[TESTING.md](docs/standards/TESTING.md) lists current verification commands, proposed test setup, test conventions, environment isolation, critical coverage, and CI status.

### Git workflow

[GIT_WORKFLOW.md](docs/standards/GIT_WORKFLOW.md) defines branch and commit conventions, verification of staged changes, pull request expectations, review, and merge practices.

## Project documentation

Read the relevant context before planning, implementing, or reviewing a change. These documents define the approved prototype; approval alone does not establish implementation or verification.

### Goals

[GOALS.md](GOALS.md) defines the project vision, outcomes, supplementary-learning scope, and delivery constraints.

### Requirements

[REQUIREMENTS.md](docs/REQUIREMENTS.md) defines user stories, required behaviour, acceptance criteria, and evidence expectations.

### Architecture

[ARCHITECTURE.md](ARCHITECTURE.md) defines component boundaries, authoritative rule owners, high-level interactions, and the ADR index.

### Technology stack

[TECH_STACK.md](docs/TECH_STACK.md) records approved technologies, selection rationale, and dated environment and pricing observations.

### Data model

[DATA_MODEL.md](docs/DATA_MODEL.md) defines entities, relationships, the record catalogue, constraints, conventions, migrations, and retention policy.

### System design

[SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) defines workflows, interfaces, graph and evidence contracts, processing limits, recovery, and spending controls.

### Architectural decision records

[Architectural decision records](ARCHITECTURE.md#architectural-decision-records) preserve historical decision context, alternatives, and consequences in `docs/adr/`.

### Open items

[OPEN_ITEMS.md](OPEN_ITEMS.md) is the sole register for outstanding decisions, human inputs, implementation, verification, responsibility, and milestone dependencies.

Keep detailed definitions in their owning document and outstanding-work status in OPEN_ITEMS.md. Apply each open item's stated milestone; do not treat every item as blocking all development or assume an unresolved choice has been approved. Preserve the requirements and use recorded evidence for implementation and acceptance claims.

## Documentation Governance (STRICT)
- **Read-Only Source of Truth:** Treat `docs/` and `README.md` as strictly READ-ONLY during brainstorming, planning, and exploratory discussions.
- **No Unapproved Edits:** Never modify, create, or delete official documentation files unless I explicitly type the phrase: "APPROVE DOC UPDATE".
- **Use a Scratchpad:** Write all rough ideas, drafts, and iterations to `scratchpad.md` (or keep them in chat).
- **Propose Before Writing:** When we finish brainstorming, present a bulleted summary of proposed doc changes first and wait for my approval.


## Feature readiness

Before creating a feature spec or implementation plan, or implementing new product behaviour, use [feature-ready](.agents/skills/feature-ready/SKILL.md). Interview the user, resolve applicable decisions from OPEN_ITEMS.md, and obtain confirmation of the scope and decision summary before writing the spec and plan. Resume from a confirmed handoff when it remains current. Routine fixes that restore already-approved behaviour do not need a new feature interview.
