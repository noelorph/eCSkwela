---
phase: "03"
slug: files-and-processing
status: planned
created: "2026-11-19"
---

# Phase 3 UI design contract

Use the [Phase 2 account shell, visual system, editor, and lesson navigation](../02-authoring-and-learning/02-UI-SPEC.md). Retain the established Geist type sizes, slate and white surfaces, `#1D4ED8` action and focus treatment, rounded controls, and 16 px mobile gutters. Stack controls and content in reading order at small widths. Target 320 CSS px reflow and 44 px controls. The professor interactions apply the choices recorded in [03-CONTEXT.md](03-CONTEXT.md#user-decisions).

| Surface | Interaction |
| --- | --- |
| Professor course workspace | Keep one Create course action and ask for Text or Video before opening the appropriate editor. Reopen existing drafts in their saved format. Keep Lessons, Assessments, and Review. Apply the existing unsaved-edit prompt on affected navigation and keep work visible on failed saves. D-07. |
| Text draft import | In Lessons, offer Import document with a labelled chooser and the PDF, DOCX, PPTX and 10 MiB limits. Show only the draft's most recent import on reentry. Show Queued, Processing, ready-to-review, or Failed with a clear cause. Offer Cancel import while active, Retry import with the saved original for temporary failures, and Choose another file for rejected input. Pause polling when hidden or offline, resume the same job on return, and stop at terminal status. Announce changed status politely and keep focus on the user's current task. D-09, D-11, D-12. |
| Extraction review | In the same Lessons tab, show Download original, ordered source references, readable content, and warnings next to the affected source. Give each editable field a source label. Offer Save corrections and Confirm extraction. Show the confirmed revision and a recovery path for stale or failed saves. Use in lesson opens a new unsaved lesson prefilled with selected confirmed text for explicit review and saving. Link to source details from lessons that retain an import reference. D-09–D-11. |
| Video authoring | In the existing Lessons editor, keep the 25 MiB MP4 chooser, protected preview, caption upload, and descriptive transcript with visual information together for each lesson. Link missing media or accessibility items from Review. Keep the assessment editor manual. D-08. |
| Student study | Keep the ordered outline, Previous/Next and Mark lesson complete from Phase 2. Use browser-native controls, caption tracks, and the descriptive transcript next to the video. Keep the assessment and progress actions available under the same authorised learning flow. Show a clear recovery or access message when media is unavailable. |

Verify readable status and error text, accessible names, keyboard operation and focus return, mobile reflow, and 200% zoom. In addition to axe, inspect caption content and timings, transcript equivalence, native player keyboard controls, essential visual descriptions, and status announcements with a screen reader. Record the browsers and applicable OI-005 and OI-026 evidence.
