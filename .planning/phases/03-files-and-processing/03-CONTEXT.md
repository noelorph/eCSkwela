# Phase 3 context

**Gathered:** 2026-11-19
**Status:** Ready for planning

<domain>
## Phase boundary

Phase 3 adds private video learning and reviewable document extraction to the existing course flows. Its roadmap requirements are FR-COURSE-02, FR-COURSE-03, FR-COURSE-04, and NFR-PERF-03. Execution requires the verified Phase 2 authoring, publication, assessment, and enrollment boundaries, which depend on Phase 1 access. Read the Phase 2 summaries and applied schema before assigning physical modules or writing migrations.
</domain>

<decisions>

## Inherited decisions

- **D-01:** Extend the professor's existing course editor and the student's ordered, pinned-version lesson view. Apply the same publication, manual assessment, enrollment, progress, and retention rules to video and text. Provide private MP4, captions, and a descriptive transcript, with the separate 25 MiB cap. [Phase 2 context](../02-authoring-and-learning/02-CONTEXT.md) · [Private video lessons](../../../docs/SYSTEM_DESIGN.md#private-video-lessons)
- **D-02:** Serve every protected transfer through the authenticated Next.js file boundary. Check current access, live session, ownership or lesson entitlement, and applicable MFA. Keep originals owner-scoped, object keys private, and direct Storage access unable to bypass the app. [ADR-008](../../../docs/adr/ADR-008-check-current-access-per-operation.md) · [Private-file delivery](../../../docs/SYSTEM_DESIGN.md#private-file-delivery)
- **D-03:** Accept supported PDF, DOCX, and PPTX within the approved byte, expansion, text, page, and slide bounds. Preserve the original and available references, extract native text and English OCR where needed, and explain unreadable or rejected content. [Import limits](../../../docs/SYSTEM_DESIGN.md#import-limits-and-extraction-review)
- **D-04:** Let the owning professor inspect the original, edit usable extraction, and explicitly confirm it. Keep confirmation attributable to a specific run and preserve provenance through lesson versions. Apply draft and review guards to edits and use of source content. [Source records](../../../docs/DATA_MODEL.md#paths-and-processing-records) · [Saved-draft checks](../../../docs/SYSTEM_DESIGN.md#saved-draft-revision-checks)
- **D-05:** Persist status and enqueue a job identifier atomically. Use a separate Node.js worker, one authoring slot and a separate recommendation scheduling boundary. Reuse canonical job, claim, deadline, and retry rules. Expose authorised status every two seconds while the view is visible and online. [ADR-002](../../../docs/adr/ADR-002-separate-queued-worker.md) · [Job status and polling](../../../docs/SYSTEM_DESIGN.md#job-status-and-polling) · [Claims and recovery](../../../docs/SYSTEM_DESIGN.md#claims-retries-and-restart-recovery)
- **D-06:** Apply the existing isolated hosted target and exact-batch approval for hosted migrations. Use labelled, run-owned fixtures and apply the source milestone gates at real use and acceptance. Phase 4 owns generated course and assessment drafts and paid requests gated by OI-021. [ADR-010](../../../docs/adr/ADR-010-hosted-isolated-test-project.md) · [Phase 3 roadmap](../../ROADMAP.md#phase-3-files-and-processing) · [Open items](../../../OPEN_ITEMS.md)

## User decisions

### Course creation and video authoring

- **D-07:** Keep a single **Create course** action. Ask the professor to choose **Text** or **Video** before opening the corresponding editor.
- **D-08:** Put the MP4 upload, captions, descriptive transcript, and preview together for each video lesson in the existing **Lessons** editor.

### Text import and recovery

- **D-09:** Keep **Import document**, processing status, extraction review, corrections, and confirmation within the text-course **Lessons** tab.
- **D-10:** After confirmation, **Use in lesson** opens a new unsaved lesson prefilled with selected source text. The professor reviews it and explicitly saves it through the standard lesson editor.
- **D-11:** On reopening a draft, **Lessons** shows only its most recent import. Saved lessons retain links to their sources, and underlying jobs, originals, and provenance follow the approved retention rules.
- **D-12:** Offer **Retry import** with the saved original after a temporary failure and **Choose another file** when the file itself is rejected. An explicit retry starts a fresh job against the current saved draft. The automatic retry remains subject to the original job's allowance and deadlines.

</decisions>

<canonical_refs>
## Canonical references

- The [planning roadmap](../../ROADMAP.md#phase-3-files-and-processing), [project](../../PROJECT.md), [requirement map](../../REQUIREMENTS.md), and [Phase 2 context](../02-authoring-and-learning/02-CONTEXT.md) establish scope, dependency, and existing authoring decisions.
- The [source requirements](../../../docs/REQUIREMENTS.md), [architecture](../../../ARCHITECTURE.md), [system design](../../../docs/SYSTEM_DESIGN.md), [technology stack](../../../docs/TECH_STACK.md), [data model](../../../docs/DATA_MODEL.md), and [accepted ADRs](../../../ARCHITECTURE.md#architectural-decision-records) own acceptance and technical contracts.
- [Open items](../../../OPEN_ITEMS.md) owns outstanding milestones. The [project standards](../../../AGENTS.md#project-standards-always-read) govern execution and verification.
</canonical_refs>

## Execution guidance

- Apply `ponytail` at its default full level throughout implementation. Reuse the existing access, course, Markdown, enrollment, and test boundaries. Use platform primitives and the selected parser where they satisfy the contracts. Put a focused check beside each new trust boundary, parser rule, or state transition.
- Read all four standards and the installed Next.js Route Handlers, Server Actions, and data-security guides before touching the relevant implementation. Use the repository [Supabase](../../../.agents/skills/supabase/SKILL.md) and [Supabase server](../../../.agents/skills/supabase-server/SKILL.md) skills at those boundaries. Use `OPEN_ITEMS.md` for gate status. Real content, hosted operations, and acceptance evidence each have source-defined prerequisites.
