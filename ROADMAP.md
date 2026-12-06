# eCSkwela roadmap

**Updated:** December 6, 2026 · **Original finish target:** November 26 · **Original demonstration target:** November 27

Phase 1 is closed. The owner approved the Phase 2 implementation, and Phase 3 files and processing are in the development checkout. Manual verification, Phase 3 review fixes, and integrated release work remain open. The dates below are the original milestone windows. See the [planning progress](.planning/ROADMAP.md#progress) and [open items](OPEN_ITEMS.md).

Foundation → Learning → Files and processing → AI and paths → Evaluation and demonstration

Check off an outcome when its linked evidence meets the applicable acceptance criteria. [OPEN_ITEMS.md](OPEN_ITEMS.md) owns detailed status and blockers. The [requirements](docs/REQUIREMENTS.md) define acceptance.

## 1. Foundation and access · November 17–18

**Milestone:** Each role can securely access its part of the application.

The owner approved Phase 1 closeout on November 21. Hosted fixtures covered account journeys and test-project mail. The Phase 1 demo release gate passed and packaged `eb1f2bd`. Actual demo mail, verification of the later checkout for release, and prototype-wide accessibility evidence remain open. Administrator factor reset remains unavailable under the owner's recovery decision. See the [Phase 1 verification](.planning/phases/01-foundation-and-access/01-VERIFICATION.md), [email evidence](OPEN_ITEMS.md#oi-003), and [MFA recovery decision](OPEN_ITEMS.md#oi-004).

- [ ] Development and isolated test environments are reproducible; automated checks run. ([Tooling](OPEN_ITEMS.md#oi-013), [setup](OPEN_ITEMS.md#oi-022), [hosted readiness](OPEN_ITEMS.md#oi-023))
- [ ] Initial database records and role/ownership protections work. ([Database](OPEN_ITEMS.md#oi-014))
- [ ] Registration, approval, sign-in, recovery, administrator MFA, and profile management work. ([Accounts](OPEN_ITEMS.md#oi-015))

## 2. Authoring and learning · November 19–20

**Milestone:** A professor publishes a text course; a student studies, passes, and earns a badge.

The Phase 2 fixture journeys verified manual authoring, versioned grading, diagnostic retakes, enrollment and badges. The owner approved the implementation on November 22. Four manual checks and real content and policy inputs remain open. See the [Phase 2 verification](.planning/phases/02-authoring-and-learning/02-VERIFICATION.md) and [human worksheet](.planning/phases/02-authoring-and-learning/02-HUMAN-UAT.md).

- [ ] Course authoring, review, publication, revisions, and administrator moderation work. ([Authoring](OPEN_ITEMS.md#oi-017))
- [ ] Diagnostics and course assessments produce correctly graded results. ([Assessments](OPEN_ITEMS.md#oi-017))
- [ ] Enrollment, saved courses, progress views, prerequisites, completion, and badges work without losing history. ([Learning](OPEN_ITEMS.md#oi-017))

## 3. Files and processing · November 21–22

**Milestone:** Professors can use private video and imported documents with recoverable processing.

The private media, document extraction, provenance and worker flows passed isolated fixture checks. Plan 03-07 awaits reference and human verification. The review fixes cover aggregate file intake and storage, extraction admission and fair dispatch, and correction retries. See the [Phase 3 evidence](.planning/phases/03-files-and-processing/03-07-SUMMARY.md), [file intake](OPEN_ITEMS.md#oi-016), [queue](OPEN_ITEMS.md#oi-019), and [review retry](OPEN_ITEMS.md#oi-020) items.

- [ ] Private video playback, seeking, captions/transcripts, and safe lesson rendering work. ([Assets](OPEN_ITEMS.md#oi-016), [media evidence](OPEN_ITEMS.md#oi-026))
- [ ] Background jobs show progress and recover safely from failures and restarts. ([Worker](OPEN_ITEMS.md#oi-019))
- [ ] Readable, scanned, and mixed PDFs, DOCX, and PPTX support extraction and professor review. ([Imports](OPEN_ITEMS.md#oi-020), [import evidence](OPEN_ITEMS.md#oi-025))

## 4. AI and learning paths · November 22–23

**Milestone:** Students receive explained recommendations and can accept, follow, and revise saved paths.

Planning, fixture-based path validation, and spending control work can begin where independent. Recommendation generation needs a reviewed diagnostic and published catalogue. Paid generation requires the spending controls in OI-021. See the [Phase 4 dependencies](.planning/ROADMAP.md#phase-4-ai-and-learning-paths).

- [ ] Spending controls protect the $5 allocation before any paid generation. ([AI controls](OPEN_ITEMS.md#oi-021))
- [ ] AI course drafting, assessment drafting, and recommendations work with controlled live evidence. ([Live AI](OPEN_ITEMS.md#oi-027))
- [ ] Validated paths support preview, explicit acceptance, revisions, deletion, and equivalent diagram/list views. ([Paths](OPEN_ITEMS.md#oi-018))
- [ ] All twelve specialisations have usable, reviewed example paths. ([Content](OPEN_ITEMS.md#oi-009), [journey evidence](OPEN_ITEMS.md#oi-024))

## 5. Evaluation and demonstration · November 24–25

**Milestone:** The integrated prototype is checked, evaluated, and rehearsed.

On November 27, the hosted Auth and schema gate passed and GitHub Actions uploaded the demo source archive for `0fa1cfe`. The later `17f8908` checkout audit found all 32 source migration IDs on both hosted targets. Deployment verification, integrated app and worker rehearsal, reference measurements, and evaluation remain pending. See the [release run](https://github.com/noelorph/eCSkwela/actions/runs/45942329384), [release setup](OPEN_ITEMS.md#oi-022), and [technical evidence](OPEN_ITEMS.md#oi-024).

- [ ] All role journeys and critical security, grading, history, and recovery checks pass. ([Technical evidence](OPEN_ITEMS.md#oi-024))
- [ ] Performance, accessibility, and mobile checks are recorded. ([Performance](OPEN_ITEMS.md#oi-028), [accessibility](OPEN_ITEMS.md#oi-029))
- [ ] Actual faculty feedback and usability results from ten students are recorded. ([Faculty](OPEN_ITEMS.md#oi-030), [students](OPEN_ITEMS.md#oi-031))
- [ ] Setup and demonstration are rehearsed, with limitations and remaining AI allowance documented. ([Setup](OPEN_ITEMS.md#oi-022), [live AI evidence](OPEN_ITEMS.md#oi-027))

## Start now and carry through every phase

- Resolve [early decisions and inputs](OPEN_ITEMS.md#register) before their affected milestones; independent work can continue.
- Prepare and review lessons, diagnostics, assessment policies, and questions alongside development. ([Content inputs](OPEN_ITEMS.md#oi-009))
- Arrange faculty review and ten student participants early. ([Faculty arrangements](OPEN_ITEMS.md#oi-007), [student arrangements](OPEN_ITEMS.md#oi-008))

Verify each increment as it is built. File/worker support is needed for AI authoring; independent path validation and spending work can start earlier. Report technical completion, demonstration readiness, and educational evaluation separately under [GOALS.md](GOALS.md#meaning-of-completion).
