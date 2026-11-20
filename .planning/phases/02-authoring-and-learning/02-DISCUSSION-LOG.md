# Phase 2: Authoring and learning - Discussion Log

This is the record of options considered. The accepted decisions for planning are in [02-CONTEXT.md](02-CONTEXT.md).

**Date:** 2026-11-19
**Phase:** 02-Authoring and learning
**Areas discussed:** Course editor and publication, Student dashboard and catalogue, Lesson and assessment experience, Progress and completion, First-time diagnostic, Professor course workspace, Lesson editing, Assessment editing

## Course editor and publication

### How should professors move between lessons, assessments, and publication review?

- Tabbed editor (selected)
- Guided steps
- Single editor page

Tabbed editor with Lessons, Assessments, and Review. Professors can switch tabs and save incomplete drafts.

### What should happen when a professor switches tabs with unsaved edits?

- Ask before switching (selected)
- Keep edits in memory
- Save when switching

Ask before switching. Offer Save and switch, Discard and switch, or Stay here.

### What should the Review tab show first?

- Publication checklist (selected)
- Course preview
- Draft summary

Publication checklist with a link to resolve each missing policy or review. Enable Publish once all checks pass.

### How should a professor start revising a published course?

- Edit as new draft (selected)
- Open version history first

Edit as new draft opens a copy of the published version in the same editor and shows the live and editable versions. Existing enrollments and results keep their original versions.

## Student dashboard and catalogue

### What should the dashboard put first when a student signs in?

- Continue learning (selected)
- Browse courses
- Take the diagnostic

Lead with Continue learning and enrolled courses. Use Browse courses as the primary action before the first enrollment. Keep the diagnostic as a separate visible entry.

### Where should students find their bookmarked courses?

- Saved courses on the dashboard
- Saved view in the catalogue (selected)

Give the catalogue a dedicated Saved view for bookmarks, linked from the dashboard.

### Where should the Enroll action appear?

- Course details only (selected)
- Catalogue cards and course details

Put Enroll on the course details page. Show outstanding prerequisites there as completion conditions and allow immediate enrollment.

### What should students see on a course card in the catalogue?

- Title and short description (selected)
- Title, short description, and prerequisite status

Show the title, short description, bookmark control, and Enrolled status where applicable. Present prerequisites on the course details page.

## Lesson and assessment experience

### How should students move through a text course?

- One lesson at a time (selected)
- All lessons on one page

Show one lesson at a time, with Previous and Next links and an outline for jumping between lessons. Students explicitly mark required lessons as complete.

### How should students move through an assessment or diagnostic?

- One question at a time (selected)
- All questions on one page

Show one question at a time and indicate the question count. Students can go back and revise answers, and can identify unanswered questions before a single final submission.

### Where should students land after submitting?

- Dedicated results page (selected)
- Results on the assessment overview

Give each submitted attempt a revisitable results page. Show the score, course assessment pass status and remaining attempts, and diagnostic topic outcomes where applicable. Release answers and explanations according to the published feedback policy.

### What should students see when they return to the Diagnostic page after completing an attempt?

- Latest completed result first (selected)
- Attempt history first

Lead with the latest completed result and link to earlier attempts. Offer Retake or Resume retake as applicable, and keep the latest completed result visible during an unfinished retake.

### How should students save their place in an unfinished assessment or diagnostic?

- Save as they go (selected)
- Save and exit

Save the current answer as the student moves between questions so they can resume where they left off. Grade only after final submission.

### What should happen after the last question?

- Review before submitting (selected)
- Submit from the last question

Show a review screen with each question's answered or unanswered status, links to revisit questions, and a Submit answers action.

### What should students see before starting a course assessment?

- Assessment overview (selected)
- Open the first question directly

Show an assessment overview with the question count, passing threshold, remaining attempts, and feedback timing above Start assessment.

### What should be the primary action on a course assessment result?

- Match the outcome (selected)
- Always show Back to course first

Lead with Try again after a nonpassing result with attempts left. Lead with Back to course after a pass or when no attempts remain. Any further attempt must follow the published policy.

## Progress and completion

### How should students see what remains before they complete a course?

- Completion checklist (selected)
- Next action first

Lead with a completion checklist on the course progress page. Group required lessons, assessments, and prerequisites, show their status, and link to available next actions.

### How should students receive their badge once they meet every condition?

- Automatic verification (selected)
- Check completion button

Check completion automatically when a student records qualifying progress or completes an outstanding prerequisite. Show the badge when the backend verifies all conditions.

### Where should students see an earned badge?

- Dashboard and course progress page (selected)
- Course progress page

Show badges on the student dashboard and the completed course's progress page with the course title and completion date.

### What should professors see first when they open progress for a course they own?

- Course summary first (selected)
- Roster first

Lead with enrolled, in-progress, and completed counts, followed by a roster showing each student's progress in that course.

## First-time diagnostic

### What should a student see before starting the diagnostic?

- Diagnostic overview (selected)
- Brief introduction

Open a dedicated Diagnostic overview that explains computer science foundations and how the diagnostic helps tailor learning paths. Show the question count and Start diagnostic, and explain that students can browse and study at any time.

### What should the Diagnostic page show when a reviewed version is unavailable?

- Unavailable message and Browse courses
- Unavailable message and Back to dashboard (selected)

Explain that the diagnostic is currently unavailable and offer Back to dashboard.

### How much topic detail should the overview show before a student starts?

- Show the topic names (selected)
- Keep the overview brief

List the topic names covered by the published diagnostic.

### What should be the main action after a student sees their first diagnostic result?

- Back to dashboard (selected)
- Back to Diagnostic

Use Back to dashboard as the primary action. The results page remains accessible from Diagnostic.

## Professor course workspace

### How should professors find drafts and published courses?

- One row per course (selected)
- Separate Drafts and Published views

Use one row per course with Draft, Published, or Published · Revision in progress status. A course with a live version and an editable revision stays in one row.

### What should the main action on each row be?

- Match the course status (selected)
- Open a course overview from every row

Show Continue draft, Resume revision, or View course, depending on the status. View course opens the published course overview, which offers Edit as new draft.

### What should happen when a professor selects Create course?

- Open the text editor immediately (selected)
- Ask for a title first

Open the Phase 2 text editor immediately. Professors can enter a title, write lessons, and save an incomplete draft.

### Where should Delete draft appear?

- In the course row's actions menu (selected)
- Inside the draft editor

Place Delete draft in the course row's actions menu. Identify the draft in the confirmation. When deleting a draft revision, explain that the published course remains available.

## Lesson editing

### How should professors preview a Markdown lesson while editing it?

- Write and Preview tabs
- Side-by-side preview on desktop (selected)

Show Markdown and the rendered preview side by side on wide screens. Use Write and Preview tabs on smaller screens.

### How should professors reorder lessons?

- Move up and Move down buttons (selected)
- Drag and drop with buttons

Provide Move up and Move down buttons in the lesson outline for keyboard, mouse, and touch use.

### Where should professors choose which lessons count toward course completion?

- In each lesson editor
- Together on the Review tab (selected)

List all lessons together on the Review tab and let professors explicitly set each lesson to Required or Optional there.

### What should happen if a professor tries to delete a draft lesson referenced by assessment questions?

- Show the affected questions first (selected)
- Offer to remove the references

Show and link to the affected questions. The professor updates their references before deleting the lesson.

## Assessment editing

### How should professors move between questions while editing an assessment?

- Question list and focused editor (selected)
- All questions in one editor

Use an ordered question list and a focused editor for one question at a time. Show the prompt, options, answer key, explanation, and topic mappings in that editor.

### How should the editor flag questions that still need work?

- Show status in the question list (selected)
- Show issues inside the editor and on Review

Show missing-field status in the question list. Opening a flagged question identifies the specific fields that still need work.

### Where should professors set each assessment’s passing percentage, attempt rule, feedback timing, and Required or Optional status?

- In the assessment editor (selected)
- Together on the Review tab

Put each assessment’s passing percentage, attempt rule, feedback timing, and Required or Optional status in its editor. The Review tab links to missing settings.

### Where should professors confirm that they’ve reviewed an assessment?

- In the assessment editor (selected)
- On the Review tab

Confirm review in the assessment editor, where the professor can inspect the questions, answer keys, and policies. Show the confirmation status in the course publication checklist.

## Follow-up discussion

The user asked how the two course formats relate to the **Create course** action. The approved requirements describe blog-style text and private video. The user chose to open the Phase 2 text editor immediately. A format choice was suggested for when both formats are available.
