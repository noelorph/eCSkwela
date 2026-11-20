---
phase: "02"
slug: authoring-and-learning
status: approved
shadcn_initialized: false
preset: none
created: "2026-11-19"
---

# Phase 2 UI design contract

Use the Phase 1 light account shell, Geist Sans, Tailwind utilities, semantic controls, and accessible account menu. Maintain the established palette and spacing. The Phase 2 decisions are in [02-CONTEXT.md](02-CONTEXT.md).

## Visual and responsive system

| Element | Contract |
| --- | --- |
| Colour | Use the Phase 1 slate background `#F8FAFC`, white surfaces, `#172033` text, `#CBD5E1` borders, and `#1D4ED8` accent for actions and focus. Pair success, warnings, and errors with text. Use destructive colour for confirmation actions. |
| Type | Use the Phase 1 28 px page heading, 20 px section heading, 16 px body, and 14 px labels. Keep lesson prose at a readable width and allow code blocks and wide tables to scroll within their own labelled regions. |
| Layout | Use 16 px page gutters on small screens and 32 px on wide screens. Constrain dense workspace/editor layouts to about 1120 px and primary reading content to about 720 px. At small widths, stack columns, turn roster rows into labelled records, and preserve logical reading and keyboard order. Target 44 px interactive controls and usable reflow at 320 CSS px. |
| Navigation and focus | Use clear headings and visible focus. For same-page tab widgets, expose selected state and use conventional keyboard behaviour. For navigation to another page, use regular links with current-page state. Name dialogs and return focus to the trigger when dismissed. Announce saving, errors, and grade availability without shifting focus unnecessarily. |

## Professor surfaces

| Surface | Required behaviour |
| --- | --- |
| Workspace and course overview | One row per course. Show Draft, Published, or Published · Revision in progress. Main actions are Continue draft, View course or Resume revision as applicable. Give the published overview an Edit as new draft action and access to course progress. Create course opens the text editor. The row menu contains Delete draft, with a named confirmation and preservation guidance for a live version. D-04, D-25–D-28. |
| Course editor | Lessons, Assessments and Review tabs, with live/version labels during a revision. With unsaved edits, show Save and switch, Discard and switch and Stay here. Keep the current tab and inputs when a save fails. Review leads with actionable publication checks. Show confirmed publication only after the server returns success. D-01–D-04. |
| Lessons | Show an ordered outline with Move up/down and the currently edited lesson. Show Markdown and preview side by side on wide screens and Write/Preview tabs on small screens. Link affected questions when a draft lesson cannot yet be removed. Set all lessons' Required/Optional choices from Review. D-29–D-32. |
| Assessments | Show the ordered question list next to the focused editor at wide widths and before it in the mobile reading order. Indicate incomplete questions in the list and label missing fields inline. Show course assessment policies and the explicit Confirm review action in that assessment editor. Reflect current review status on the publication checklist. D-33–D-36. |
| Course progress | Lead with enrolled, in-progress and completed counts and a roster scoped to the course. Use the same authorised fields in desktop and mobile views. Provide a clear empty state when no one is enrolled. D-20. |

## Student surfaces

| Surface | Required behaviour |
| --- | --- |
| Dashboard | Continue learning leads when courses exist. Browse courses is primary before enrollment. Give Diagnostic and Saved their own entries and place earned badges below the learning overview. D-05–D-06, D-19. |
| Catalogue and course details | Cards show title, short description, bookmark control and Enrolled where applicable. Saved is the filtered catalogue view. Course details show prerequisites as conditions for completion and provide Enroll. Keep bookmark actions independent of enrollment. D-06–D-08. |
| Study and assessment overview | Present one lesson per page with Previous/Next and an outline. Explicitly acknowledge required lessons. Before a course assessment, display question count, passing threshold, attempts remaining and feedback timing. Offer Resume where a saved attempt can continue. D-09, D-13, D-15. |
| Assessment and diagnostic questions | One question per screen, using a labelled choice group, local position and question count. Save on navigation, including to Review answers. Keep a dirty answer visible and a retry action available when saving fails. Review lists answered/unanswered status with revisitable questions. Submit answers commits one complete attempt. D-10, D-13–D-14. |
| Results | Dedicated revisitable result by attempt. Display course score, pass state and policy-derived attempts remaining. Use Try again as primary on a retryable failure, and Back to course after a pass or exhausted attempts. Diagnostics show score and topic outcomes. Use available feedback returned by the backend. D-11, D-16, D-24. |
| Diagnostic | Before start, explain its purpose, question count, published topics and immediate course availability. Show Start diagnostic or resume if the student has saved progress. Show Unavailable and Back to dashboard if the reviewed diagnostic cannot be used. Lead with the latest completed result after completion and provide earlier attempts plus Retake or Resume retake. First results lead back to the dashboard. D-12, D-21–D-24. |
| Course progress and badge | Show required lessons, passing assessments and prerequisites with status and links to available actions. Update from stored evidence, and present earned badges with course title and completion date on course progress and the dashboard. D-17–D-19. |

## Cross-surface states and copy

Use specific labels such as Save draft, Publish, Mark lesson complete, Review answers, and Submit answers. Give each awaiting action a visible status and keep pending failures recoverable without clearing confirmed or unsaved work. Describe stale saves with a way to return to the latest saved draft. Present missing reviews/policies next to the relevant controls and in the publication checklist. Focus actionable validation summaries after invalid submission. Expose only teacher-owned progress and permitted assessment feedback.

## Verification

Check language and hierarchy, responsive reflow, keyboard/focus and status announcements, empty and recovery states, consistency with the existing shell, and state/permissions mapping to the server. Verify contrast of actual rendered tokens, 320 CSS px layout and 200% zoom, visible focus, accessible names, keyboard tabs and dialogs, and long course/lesson/question copy. Cover the main professor and student workflows with Chromium and axe and record manual keyboard and screen-reader findings separately.
