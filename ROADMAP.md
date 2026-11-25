# eCSkwela roadmap

**Updated:** November 25, 2026 · **Finish target:** November 26 · **Demonstration:** November 27

Phase 1 account and access workflows, schema migrations, and guarded tests are in the repository. Earlier test results are recorded against their original runs. The demonstration target dates are provisional and at risk.

Foundation → Learning → Files and processing → AI and paths → Evaluation and demonstration

Check off an outcome only when its linked open items contain supporting evidence. This is a milestone summary; [OPEN_ITEMS.md](OPEN_ITEMS.md) owns detailed status and blockers, and [requirements](docs/REQUIREMENTS.md) own acceptance.

## 1. Foundation and access · November 17–18

**Milestone:** Each role can securely access its part of the application.

The earlier isolated runs cover the foundation schema, role and session checks, account journeys, and live Auth mail. Release verification for the subsequent Auth and UI changes and representative human review are pending. Administrator factor reset is unavailable under the recorded recovery decision. See the [technical checks](OPEN_ITEMS.md#oi-024), [email evidence](OPEN_ITEMS.md#oi-003), [accessibility review](OPEN_ITEMS.md#oi-029), and [MFA recovery decision](OPEN_ITEMS.md#oi-004).

- [ ] Development and isolated test environments are reproducible; automated checks run. ([Tooling](OPEN_ITEMS.md#oi-013), [setup](OPEN_ITEMS.md#oi-022), [hosted readiness](OPEN_ITEMS.md#oi-023))
- [ ] Initial database records and role/ownership protections work. ([Database](OPEN_ITEMS.md#oi-014))
- [ ] Registration, approval, sign-in, recovery, administrator MFA, and profile management work. ([Accounts](OPEN_ITEMS.md#oi-015))

## 2. Authoring and learning · November 19–20

**Milestone:** A professor publishes a text course; a student studies, passes, and earns a badge.

- [ ] Course authoring, review, publication, revisions, and administrator moderation work. ([Authoring](OPEN_ITEMS.md#oi-017))
- [ ] Diagnostics and course assessments produce correctly graded results. ([Assessments](OPEN_ITEMS.md#oi-017))
- [ ] Enrollment, saved courses, progress views, prerequisites, completion, and badges work without losing history. ([Learning](OPEN_ITEMS.md#oi-017))

## 3. Files and processing · November 21–22

**Milestone:** Professors can use private video and imported documents with recoverable processing.

- [ ] Private video playback, seeking, captions/transcripts, and safe lesson rendering work. ([Assets](OPEN_ITEMS.md#oi-016), [media evidence](OPEN_ITEMS.md#oi-026))
- [ ] Background jobs show progress and recover safely from failures and restarts. ([Worker](OPEN_ITEMS.md#oi-019))
- [ ] Readable, scanned, and mixed PDFs, DOCX, and PPTX support extraction and professor review. ([Imports](OPEN_ITEMS.md#oi-020), [import evidence](OPEN_ITEMS.md#oi-025))

## 4. AI and learning paths · November 22–23

**Milestone:** Students receive explained recommendations and can accept, follow, and revise saved paths.

- [ ] Spending controls protect the $5 allocation before any paid generation. ([AI controls](OPEN_ITEMS.md#oi-021))
- [ ] AI course drafting, assessment drafting, and recommendations work with controlled live evidence. ([Live AI](OPEN_ITEMS.md#oi-027))
- [ ] Validated paths support preview, explicit acceptance, revisions, deletion, and equivalent diagram/list views. ([Paths](OPEN_ITEMS.md#oi-018))
- [ ] All twelve specialisations have usable, reviewed example paths. ([Content](OPEN_ITEMS.md#oi-009), [journey evidence](OPEN_ITEMS.md#oi-024))

## 5. Evaluation and demonstration · November 24–25

**Milestone:** The integrated prototype is checked, evaluated, and rehearsed.

- [ ] All role journeys and critical security, grading, history, and recovery checks pass. ([Technical evidence](OPEN_ITEMS.md#oi-024))
- [ ] Performance, accessibility, and mobile checks are recorded. ([Performance](OPEN_ITEMS.md#oi-028), [accessibility](OPEN_ITEMS.md#oi-029))
- [ ] Actual faculty feedback and usability results from ten students are recorded. ([Faculty](OPEN_ITEMS.md#oi-030), [students](OPEN_ITEMS.md#oi-031))
- [ ] Setup and demonstration are rehearsed, with limitations and remaining AI allowance documented. ([Setup](OPEN_ITEMS.md#oi-022), [live AI evidence](OPEN_ITEMS.md#oi-027))

## Start now and carry through every phase

- Resolve [early decisions and inputs](OPEN_ITEMS.md#register) before their affected milestones; independent work can continue.
- Prepare and review lessons, diagnostics, assessment policies, and questions alongside development. ([Content inputs](OPEN_ITEMS.md#oi-009))
- Arrange faculty review and ten student participants early. ([Faculty arrangements](OPEN_ITEMS.md#oi-007), [student arrangements](OPEN_ITEMS.md#oi-008))

Verify each increment as it is built. File/worker support is needed for AI authoring; independent path validation and spending work can start earlier. Report technical completion, demonstration readiness, and educational evaluation separately under [GOALS.md](GOALS.md#meaning-of-completion).
