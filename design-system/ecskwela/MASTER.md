# eCSkwela student redesign: `/student` foundation

**Status:** Student home built and committed. Patterns for other roles (images 08–11) awaiting review. Hosted e2e not yet run. Nothing in `src/` has changed yet.
**Date:** November 25, 2026
**Scope:** Student home (`/student`) and its frame. Every other page keeps the current design until it is migrated.

This folder holds the agreed design decisions, the exact tokens, static mockups built with those tokens, and the build plan. Review the images, mark what to change, and the build follows this file.

## Contents

| Path | What it is |
| --- | --- |
| `MASTER.md` | This spec. |
| `images/01-desktop-1440.png` | Active student, desktop 1440px. Panels sit side by side. |
| `images/02-laptop-1024.png` | Active student, 1024px. Panels stack, with Resume first. |
| `images/03-mobile-390.png` | Active student, phone 390px. The sidebar becomes a top bar. |
| `images/04-mobile-drawer-390.png` | Phone with the navigation drawer open. |
| `images/05-empty-desktop-1440.png` | Approved student with no enrolments and no diagnostic. |
| `images/06-loading-desktop-1440.png` | Skeleton loading state. |
| `images/07-components.png` | Tokens, type scale, buttons (including spinner), chips, sidebar states, error card, icons. |
| `images/08-patterns.png` | New parts for other roles: form controls and errors, radio question, tabs, course cards, data table, dialog, lesson reading view. **Awaiting review.** |
| `images/09-catalogue-1440.png`, `09b-catalogue-390.png` | Example: Browse courses, built only from shared parts. **Awaiting review.** |
| `images/10-admin-applications-1440.png`, `10b-admin-applications-390.png` | Example: admin Pending applications (table on desktop, stacked cards on phones). **Awaiting review.** |
| `images/11-sign-in-1440.png`, `11b-sign-in-error-390.png` | Example: public sign-in, centred panel with no sidebar, normal and error states. **Awaiting review.** |
| `mockup/` | Source for the images. `shell.js` is the one shared frame and icon set for every role. `tokens.css` and `student.css` hold all styles, and `sheet.css` lays out the two sheets. Pages: `index.html`, `components.html`, `patterns.html`, `catalogue.html`, `admin-applications.html`, `sign-in.html`. |

To re-render after a change, run `node design-system/ecskwela/mockup/render.mjs` from the repository root. The pages use ES modules, so open them through a local server (for example `npx serve design-system/ecskwela/mockup`), not `file://`. `index.html` accepts `?state=empty`, `?state=loading`, or `?drawer=open` (at phone width). `sign-in.html` accepts `?state=error`.

The mockup uses sample data (course names, dates, the 14/20 score). The real page fills every value from existing reads.

## Agreed decisions

| # | Area | Decision |
| --- | --- | --- |
| 1 | First screen | `/student` (Student home). |
| 2 | Primary job | Resume where you left off. |
| 3 | Layout | **Resume** on the left and **Your path** on the right, as equal top-level panels. They stack when the content area is under 832px (about 1136px viewport with the sidebar), with Resume first. |
| 4 | Style | Dark developer-tool look: flat surfaces, thin borders, no heavy shadows, monospace labels and numbers. |
| 5 | Theme | Dark only. Tokens are named by role (`surface`, `ink`, `accent`) so a light theme can redefine them later. |
| 6 | Reach | Only `/student` turns dark, including its frame. Linked pages keep the current light design until migrated. |
| 7 | Accent | Violet `#A78BFA`. Green, amber, and red are reserved for status. |
| 8 | Featured course | The most recently enrolled course that is unfinished and not paused, taken from the existing `enrolled_at` order. |
| 9 | Path panel | Step 1 is the diagnostic, with real data. Steps 2 (Interests & skills) and 3 (Recommended path) are dimmed and marked Upcoming. |
| 10 | Page order | Title and Browse courses, then the metrics row, then the two panels, then the badges strip with a Saved courses link. |
| 11 | Frame | A 240px sidebar replaces the header on `/student`. On phones it becomes a slim top bar and a native `<dialog>` drawer. There is no collapse button. |
| 12 | Icons | Hand-drawn inline SVG on a 24px grid with 1.5px strokes. No new dependency. |
| 13 | Feedback | Skeletons in the panel shapes for loading. Pending buttons show a spinner (opt-in). The existing error page is restyled. Transitions are 150–200ms and respect reduced motion. Focus is a 2px violet ring. |

## Constraint: presentation only

These stay unchanged: server actions (`src/app/actions/*`), `src/lib/*`, the database and migrations, `proxy.ts`, and access checks (`canRenderCoursePage`, `requireCurrentAccess`).

These reads are reused as they are:

| Read | Already used by | Used on Home for |
| --- | --- | --- |
| `listStudentEnrollments()` | `/student` | Course list, metric counts, choosing the featured course. |
| `listStudentBadges()` | `/student` | Badges strip and count. |
| `readStudentDiagnostic()` | `/student/diagnostic` | Path step 1 and the Diagnostic metric. |
| `readStudentCourseProgress(id)` | `/student/courses/[id]/progress` | Featured course only: lesson and assessment counts and the next lesson. |
| `requireCurrentAccess()` | Root header | Sidebar account email. |
| `readProfile(access)` | `/settings/profile` | Sidebar name and initials. If it returns `null` or throws, the sidebar falls back to the email alone and Home still renders. |
| `startDiagnostic` action | `/student/diagnostic` | Start and Retake in the Path panel. |

This adds three reads per Home visit: the diagnostic overview, one course progress read, and the profile name. All three functions run unchanged.

## Tokens

Token names follow [shadcn/ui](https://ui.shadcn.com/docs/theming) so its components can adopt this theme after the demo without a rename. shadcn itself is **not** installed. The application copy lives in `src/styles/globals.css` under `.student-theme`, and `@theme inline` maps each one to a Tailwind utility (`bg-card`, `text-muted-foreground`, `border-input`, `bg-primary`). The mockup copy is `mockup/tokens.css`. Contrast ratios are measured against `background`. Text needs at least 4.5:1, and control outlines need at least 3:1.

| Token | Value | Use | Contrast |
| --- | --- | --- | --- |
| `--background` | `#0B0D12` | Page background | — |
| `--foreground` | `#E8EAF0` | Primary text | 16.2:1 |
| `--card` / `--sidebar` | `#12151C` | Panels, metrics strip, sidebar | — |
| `--secondary` | `#1A1E27` | Raised surfaces: hover rows, current nav item, next-lesson box | — |
| `--muted` / `--accent` / `--popover` | `#1A1E27` | shadcn surfaces. `accent` is a subtle hover background in shadcn, **not** the brand colour. | — |
| `--muted-foreground` | `#A1A9B8` | Secondary text | 8.2:1 |
| `--subtle-foreground` (project) | `#8A92A3` | Labels, meta | 6.2:1 (5.3:1 on secondary) |
| `--border` | `#262B36` | Decorative dividers only | 1.4:1 |
| `--border-strong` (project) | `#343A47` | Panel outlines | — |
| `--input` | `#646D7F` | Secondary button and chip outlines | 3.5:1 on card |
| `--primary` | `#A78BFA` | Violet: primary buttons, links, progress, current nav | 7.1:1 |
| `--primary-foreground` | `#0B0D12` | Text on violet | 7.1:1 |
| `--primary-hover` (project) | `#B9A3FB` | Primary button hover | — |
| `--ring` | `#A78BFA` | Focus ring | 7.1:1 |
| `--destructive` | `#F87171` | Errors | 7.0:1 |
| `--success` (project) | `#4ADE80` | Completed, passed, graded score bar | 11.2:1 |
| `--warning` (project) | `#FBBF24` | Study paused | 11.6:1 |
| `--radius` | `0.75rem` | Panels. Controls use `calc(var(--radius) - 0.25rem)`. | — |

Tailwind's own `--radius-*` and `--text-*` scales are left untouched, because existing pages use `rounded-xl` and the like. shadcn's `--radius-sm`…`--radius-xl` mapping gets added when shadcn is adopted.

The soft status fills (`*-soft`) are the status colour at 10–12% opacity. Text on them stays at 6:1 or above.

**Type.** Geist is used for text and Geist Mono for labels and numbers. Both are already loaded by `next/font`, so no new font is added.

| Role | Size and weight | Font |
| --- | --- | --- |
| Page title | 28/36, 600 | Geist |
| Featured course | 20/28, 600 | Geist |
| Panel title | 17/24, 600 | Geist |
| Body | 16/24, 400 | Geist |
| Meta | 14/20, 400 | Geist |
| Label | 12/16, 500, uppercase | Geist Mono |
| Metric | 28/32, 500, tabular figures | Geist Mono |

**Spacing** uses a 4px base: 4, 8, 12, 16, 20, 24, 32, and 40px. **Radii** are 8px for controls, 12px for panels, and a pill shape for chips. **Touch targets** are at least 44px, apart from sidebar links, which are 40px tall with full-width hit areas.

## Page anatomy

1. **Page header.** Shows "Student home" (h1) and a one-line purpose. "Browse courses" sits on the right as a secondary button, and is full width on phones. The hidden `role="status"` line "Your application is approved." stays.
2. **Metrics row.** One bordered strip with 4 tiles. It has 2 columns on phones.
   - *In progress:* courses that are not completed. The note gives the paused count.
   - *Completed:* courses that are completed. The note says "Verified".
   - *Badges:* the badge count. The note gives the latest badge date.
   - *Diagnostic:* the latest `correct/question` result, or "—" with the note "Not taken".
3. **Resume panel (left).** The heading is "Continue learning" when the student is enrolled and "Find a course" when not.
   - The featured course shows its title, version, and status chip, then a "Next lesson" box, then the required lessons as `n/m` with a violet bar, then the required assessments as `n/m`, then the "Continue learning" (primary) and "Course progress" (secondary) buttons.
   - "Other courses" lists up to 3 rows, each with the title and a status chip on the left and the existing links on the right. Link labels stay the same: Continue learning, Review lessons, Course details, and Course progress.
   - The footer has "View all courses →".
   - Empty state: "No courses yet", a note that the student can enrol before the diagnostic, and a "How a course works" list that fills the panel: 01 Enrol in a course (prerequisites are listed on each course page), 02 Study the required lessons, 03 Pass the required assessment, 04 Earn a verified badge. The steps describe the existing completion rule (required lessons confirmed, required assessments passed, prerequisites complete). The "Browse courses" action stays in the page header only, so the link name isn't duplicated.
4. **Your path panel (right).** A three-step vertical stepper.
   - Step 1, Diagnostic: "Checks your computer science foundations. Required before a personalised path." When the diagnostic is done, a result card shows the score, a green bar, and the attempt and date, followed by Retake (secondary) and View history. When it isn't, a "Start diagnostic" primary button shows. An in-progress attempt shows "Resume diagnostic" or "Resume retake", matching the diagnostic page.
   - Steps 2 and 3 have dashed markers, muted text, and an "Upcoming" chip.
   - A dashed note says: "Personalised paths arrive in a later release. Your diagnostic results will carry over."
5. **Badges strip.** Titled "Earned badges" with a count, and a "Saved courses" link on the right. Badge cards sit in a grid with a minimum width of 288px. Empty state: "Verified course completions will appear here."

### Status mapping (existing data, new chips)

| Data | Chip |
| --- | --- |
| `completed` | Complete (green) |
| `availability === "unpublished"` and not completed | Study paused (amber) |
| `started` and not completed | In progress (violet dot) |
| Otherwise | Enrolled (neutral) |

### Featured course rule

The featured course is the first course in `listStudentEnrollments()` order (newest enrolment first) where `!completed && availability !== "unpublished"`. If no course matches, the panel shows the "Other courses" list without a featured block. If there are no enrolments at all, it shows the empty state.

## Frame: sidebar and drawer

- **Desktop and laptop (768px and wider).** A sticky 240px sidebar. At the top are the logo mark `</>`, "eCSkwela", and a "student" pill. Under "Navigate" are links to Home, Courses, Diagnostic, and Saved (`/student/courses?view=saved`). At the bottom are an initials avatar, the student's full name with the email underneath (both truncated with an ellipsis), "Profile settings", and "Sign out" (the existing `SignOutForm`). The current page gets `aria-current="page"`, a raised background, a violet icon, and a 3px violet edge bar.
- **Phone (under 768px).** A 56px sticky top bar with the logo and a menu button labelled "Open navigation". The button opens `<dialog>` with `showModal()`, which gives focus trapping, Escape to close, and a backdrop. Focus lands on "Close navigation", and focus returns to the menu button when the drawer closes.
- On `/student`, the root `AccountHeader` is hidden. Every other route keeps it.

## Feedback and motion

- **Loading.** `student/loading.tsx`, or the existing Suspense fallback, renders skeleton blocks in the shape of the header, the metrics row, both panels, and the badges strip. Skeletons are `aria-hidden`, and a single `role="status"` line reads "Loading student home…". The shimmer stops when the user has set reduced motion.
- **Pending buttons.** A 16px spinner sits before the existing `pendingLabel` text (for example "Starting diagnostic…"), and the button is disabled. The spinner is opt-in through a new optional `CourseActionForm` prop, so other pages are unaffected.
- **Errors.** `student/error.tsx` keeps its copy, its "Try again" retry, and its "Back to dashboard" link. On `/student` it renders as a dark panel with a red info icon.
- **Motion.** Colour and background transitions run 150ms (hover) to 200ms with `cubic-bezier(0.2, 0, 0, 1)`. They drop to 0ms under `prefers-reduced-motion`.
- **Focus.** Every interactive element gets a `:focus-visible` 2px violet outline with a 2px offset.

## Accessibility checks (planned in build)

- The panels keep their existing headings and IDs: `continue-learning-heading`, `badges-heading`, and the h1 "Student home". Links keep their existing accessible names and `aria-describedby` course titles.
- Progress bars use `role="progressbar"` with value attributes, and the number is always shown as text too.
- Status is never shown by colour alone, because every chip has a text label.
- The sidebar uses `<nav aria-label="Student">`. Icons are `aria-hidden`.
- Run axe through the existing Playwright accessibility setup at 1440, 1024, and 390px.

## Build plan

> Historical plan for the first build. Current paths are under "Source layout".

The files below change in `src/`, and none of them are in `src/lib` or `src/app/actions`.

1. `src/styles/globals.css`: the tokens, mapped through `@theme inline` and valued under `.student-theme`, plus the transitional header and wrapper rules.
2. `src/components/student/student-icons.tsx`: inline SVG icon components.
3. `src/components/student/student-shell.tsx` and `student-shell.module.css`: the sidebar, top bar, and drawer (a client island for the dialog only).
4. `src/app/(account)/student/page.tsx`: the new structure. It keeps the access guard and uses the reads listed above.
5. Split `page.tsx` into the sections `home-metrics.tsx`, `resume-panel.tsx`, `path-panel.tsx`, and `badges-strip.tsx`, and add `student-home.module.css`.
6. Restyle `course-badge.tsx` and `course-progress-status.tsx`, or add Home-only variants if the progress page still needs the old look.
7. Add an optional `CourseActionForm` spinner prop. The default behaviour stays the same.
8. Hide `AccountHeader` on `/student` and give the route `.student-theme`. This needs a check of how the root layout and `CourseWorkspace` are wrapped (see the open questions).
9. Add `student/loading.tsx` with the skeleton.
10. Verify: run `npm run lint`, `npm run typecheck`, and `npm run test:unit`, plus the existing e2e specs that touch `/student` (`student-learning`, `phase-02-accessibility`, `phase-02-tracer`, `course-progress`, `profile-access`, `phase-access`). Then render the real page at 1440, 1024, and 390px and compare it against these images.

**Test-facing names that must survive:** the heading "Student home", the headings "Continue learning" and "Earned badges", the links "Browse courses", "Saved courses", "Continue learning", "Course progress", and "Diagnostic", and the status text "Your application is approved.". The sidebar adds a second "Diagnostic" link and a second "Saved" entry. To avoid strict-mode duplicates in the e2e tests, the sidebar link is named "Saved", not "Saved courses", and the Path panel uses "View history", not "Diagnostic". The sidebar's "Diagnostic" link plays the role of the current page's Diagnostic heading link, which this design removes. `phase-02-accessibility.spec.ts:289` needs a check during the build.

## Review decisions (November 25, 2026)

| # | Question | Decision |
| --- | --- | --- |
| 1 | Path panel falls below the fold at 1024px | Accepted. |
| 2 | Spare height in the empty Resume panel | Fill it. Added the "How a course works" list. |
| 3 | Metric notes ("Verified", "Latest Nov 20") | Keep for now. |
| 4 | "student" role pill next to the logo | Keep. |
| 5 | Student name in the sidebar | Show it, using the existing `readProfile`, with the email as a fallback. |
| 6 | How to hide `AccountHeader` on `/student` | Hide it on `/student` with the CSS `:has()` rule (the `phase-one.css` pattern) until the whole system is redesigned. |
| 7 | Where tokens live | `src/styles/globals.css`, mapped through `@theme inline`, valued under `.student-theme` until more pages migrate. |
| 8 | Token names | shadcn-compatible now. shadcn/ui itself waits until after the demo. |
| 9 | Professor and admin screens | Same dark theme and frame as students. Only the navigation links differ by role. |
| 10 | Public pages (sign-in, register, password reset, email confirmation) | Dark theme, centred panel, no sidebar. |

## Verification receipt (mockup only)

The images were rendered with Playwright Chromium at a device scale factor of 2, with reduced motion on and fonts loaded, using `mockup/render.mjs`. All seven images were inspected after the fixes. These fixes were applied during review:

- The sidebar column now extends to the page bottom.
- "Other courses" rows use a consistent title-and-chip block beside the links.
- Badge dates use sans text.
- The empty-state header button is secondary, so "Start diagnostic" is the only primary action.
- The drawer focuses the close button on open.
- The error card copy matches `student/error.tsx`.
- After review: the empty Resume panel is filled with "How a course works", and the sidebar shows the name, initials, and email.

SHA-256 at render time:

```
3ce8c4de04c0cbb489dde078c6bfdc18b44c544d99ed4d750896706f60a4a366  images/01-desktop-1440.png
00c93443eed697bc3395a011a4b0a00b2afce9f453ed3b1d30fc8ac24f55c212  images/02-laptop-1024.png
33403e659337331bcf6ce2405871d78dac4ba4dbd8d3198806b6616772b6c430  images/03-mobile-390.png
64969d614ffc1e916c0d2153aa3843fca4b1cfb8d512b0b1dd525a81c583f6e0  images/04-mobile-drawer-390.png
15ef9bee78466527062f38e58129ee8e60c2ded3abb231a25b3026d554c7239f  images/05-empty-desktop-1440.png
98da099a2df9cc061bac053dd48aa20d6eb2a1106d775af9d0f58e46435d0143  images/06-loading-desktop-1440.png
d1678403b949f3d27e638842072bd64450c3a460b4cfef479195cbc7fbc4b41d  images/07-components.png
cab992883fac2be651d7d9618161ce502725ca55f8e289da7c1b5caf0a238cb0  mockup/tokens.css
4846ea264e760f19a9b046ad69a112b94779d3037029e91b44b86c50d7cf7116  mockup/student.css
32758313b72c0ac61ddef095acf8e38086a239b14a94eca8714d340ea762f91b  mockup/index.html
947de01e31b279c90550cde9d5f6ae1d240c2536b6a292c7ef3dbaf850d1b817  mockup/components.html
```

These hashes cover the static mockups only. The built page is recorded under "Build status" below.

## Proposed role navigation (awaiting review)

| Role | Sidebar links |
| --- | --- |
| Student | Home, Courses, Diagnostic, Saved |
| Professor | Home, New course |
| Admin | Overview, Applications |

Profile settings and Sign out sit behind "Account menu" for every role. Images 01–06 were re-rendered so the mockup sidebar matches the build, and their content now uses the built wording ("Course in progress", "Next required lesson", "Course completion badge").

## Build status (November 25, 2026)

> Paths below are as first built. See [Source layout](#source-layout) for current locations.

**Changed in `src/`** (no changes to `src/lib`, `src/app/actions`, migrations, `proxy.ts`, or access checks):

- `styles/globals.css`: shadcn-named tokens in `@theme inline`, values under `.student-theme`, transitional `:has()` rules that hide `AccountHeader` and neutralise the light `CourseWorkspace` wrapper only while the student frame is visible, dark theming for the shared `[data-phase-one-action]` buttons, and `.action-spinner`.
- `components/student/`: `student-icons`, `student-nav-links`, `student-nav-drawer` (native `<dialog>`, closes when Next hides the route), `student-shell`, plus `student-shell.module.css` and `student-ui.module.css`.
- `app/(account)/student/`: `page.tsx` rebuilt from `home-metrics`, `resume-panel`, `path-panel`, `badges-strip`, and `home-skeleton` (the Suspense fallback), plus `student-home.module.css`. `error.tsx` renders inside the dark frame on `/student` only, with unchanged copy and actions.
- `student-home-model.ts` holds the presentation rules (featured course, status labels, metric counts, diagnostic next action, progress percent, initials). It was written test-first, against `student-home-model.test.ts` (14 cases).
- `components/courses/course-action-form.tsx`: new optional `showSpinner` prop, off by default. Only the Path panel's Start/Retake uses it.
- The student layout itself is unchanged. A client segment check in the layout blocked prerendering under `cacheComponents`, so the frame is rendered by the page instead.

**Deliberate differences from the mockup**

- Profile settings and Sign out sit behind the existing "Account menu" disclosure, in the sidebar on desktop and the top bar on phones. The shared `AccountMenu` is reused so existing e2e tests that open "Account menu" keep working.
- Status chips use the existing wording: "Course complete", "Course in progress", "Study paused", "Enrolled".
- Badge cards keep the "Course completion badge" line and `<time datetime>`, which e2e tests assert.
- The Path panel's "Diagnostic" step title is a link to `/student/diagnostic`, so a visible "Diagnostic" link exists at 320px as `phase-02-accessibility` expects.
- The h1 keeps the focus ring after `PageTitle` moves focus to it, consistent with other pages.

**Verified**

| Check | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm run test:unit` | 29 files, 224 tests pass (includes the 14 new model tests; they failed before the model existed) |
| `npm run build` | Pass; `/student` builds as partial prerender |
| Rendered with sample props in `next dev`, Chromium, reduced motion, axe | Active at 1440/1024/390/320, empty at 1440, loading at 1440, drawer at 390: 0 axe violations, exactly one visible h1, no horizontal overflow, shared header hidden. Drawer focuses "Close navigation" and closes on Escape. `/sign-in` still renders the light design with its header. |

**Not verified**

- The hosted e2e specs that touch `/student` (`student-learning`, `phase-02-accessibility`, `phase-02-tracer`, `course-progress`, `profile-access`, `phase-access`) did not run. Their fixtures need `ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN`, which is not in the local environment. To run them: set that token, then `ECSKWELA_TEST_PORT=3101 npm run test:e2e -- <spec>`. Port 3100 is held by another local server.
- The real data path (signed-in student, hosted reads) has not been rendered. The preview used the same components with sample props.

Built renders (SHA-256):

```
851cf4c7910746b9b38228f16e71cd2cfa11a03d6a5fdc5ba7bdd5b7b4922c9a  images/built/active-1440.png
e426743b0d4bd4b234010bdb3035e380aab98740aee097728fdabc0168950291  images/built/active-1024.png
a0470c3abdaa273341cc9ce2c3f4a37e5bae2d2c85ef69b9f7cd8d3a316242b4  images/built/active-390.png
93fa973ad9f2c252e2e88feaa373b9d45109641f52be3464fdcb0a2fb33f753f  images/built/active-320.png
0e8611808d90a3f9be9a1e6c14cd702d4752a5419fa338b231888ab0babc4937  images/built/drawer-390.png
f0e9987815a1a4387e4c7cdaeb49b6431ace07dfd25303edcdc9c8729edd0f23  images/built/empty-1440.png
5d61e5a5df3b4e039bcf688ca4819a71e037f8dd912824606d7822d068776a4f  images/built/loading-1440.png
```

## Source layout

Routes compose the application shell and feature components. Shared UI primitives use the global design tokens. See the [source layout](../../ARCHITECTURE.md#source-layout) for backend and worker ownership.

```
src/
  styles/globals.css           Tokens (@theme inline) and .app-theme values
  styles/transitional.css      Temporary legacy-frame rules and button theming; delete when no legacy page remains
  components/ui/               icon, page-header, metric-strip, empty-state, notice, status-chip,
                               progress-bar (+ test), skeleton, tabs, error-summary, field;
                               panel / text / actions / form / data-table / dialog style modules
  app/_components/             AppShell, SidebarIdentity, navigation, PublicFrame, legacy header and workspace
  features/accounts/           Application review and profile UI, authentication forms and AuthPanel
  features/courses/            Catalogue cards, authoring editor and import review
  features/assessments/        Diagnostic next action, assessment policy, editor and attempt history
  features/learning/           Lesson study, course progress, badges, learning workspace error
  app/(authentication)/        PublicFrame for sign-in, registration, password recovery and MFA
  app/(account-access)/        PublicFrame for application status and restricted access
  app/(app)/student/           Student home, catalogue, course details, lessons, progress, diagnostic, attempts
    _components/               Home panels, loading skeleton and home stylesheet
    _lib/                      Home presentation model and its __test__/ folder
  app/(app)/professor/         Professor home, course authoring and course progress
  app/admin/                   Administrator home and application review
  app/settings/profile/        Profile settings
  app/auth/                    Confirmation and recovery callback handlers
  app/api/                     Authoring job and file handlers
  styles/fonts.ts              Geist font variables shared by the App Router and Pages Router
```

All student pages share the [student layout](<../../src/app/(app)/student/layout.tsx>).

**Migrating a page:** use the layout for its area, then rebuild only its markup from `components/ui`. Keep every accessible name the e2e specs use. Split rendering from data reads (as `catalogue-view.tsx`, `application-queue.tsx` and `application-record.tsx` do) so the view can be checked with sample data. Shared rules get a colocated test before a second page uses them. When nothing uses the legacy frame, delete `transitional.css`, `phase-one.css`, `CourseWorkspace` and the root-layout `AccountHeader`.

**Still duplicated, removed when its page migrates:** the light `course-badge.tsx` versus the badge card in `badges-strip.tsx` (progress page), `course-progress-status.tsx` versus `courseStatus()` (progress page), and the inline next-action logic on `/student/diagnostic` versus `diagnosticNextAction()`.

**Buttons** still use the `data-phase-one-action="primary|secondary|destructive"` attribute, themed in `transitional.css`. A `ui/button` component replaces it before `transitional.css` can go.
