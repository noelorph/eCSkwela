---
phase: "01"
slug: "foundation-and-access"
status: approved
shadcn_initialized: false
preset: none
created: "2026-11-18"
---

# Phase 1 — UI Design Contract

> Visual and interaction contract for the Foundation and access phase. This contract implements the locked Phase 1 choices in [CONTEXT](01-CONTEXT.md), the access/recovery boundary in [RESEARCH](01-RESEARCH.md), and the acceptance sources [Requirements](../../../docs/REQUIREMENTS.md), [System design](../../../docs/SYSTEM_DESIGN.md), and [Open items](../../../OPEN_ITEMS.md). It is not evidence that any workflow is implemented or verified.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none — use installed Tailwind CSS 4 and semantic HTML controls |
| Preset | not applicable |
| Component library | none; do not initialise shadcn or add Radix, an icon package, animation package, imagery, or a new font in this phase |
| Icon library | none; text labels are required for Phase 1 controls. A decorative inline SVG is optional only when it adds no meaning beyond adjacent visible text. |
| Font | Geist Sans via the existing root layout; Geist Mono only for the manually entered TOTP setup key |
| Visual direction | Clean, light academic interface: quiet slate surfaces, white cards, one restrained blue accent, flat 1px borders, and no decorative illustration or dashboard chrome. |

The starter's system dark-mode override is not a Phase 1 design requirement. Phase 1 account pages are deliberately light; no interface state relies on colour alone.

---

## Spacing Scale

Declared values (multiples of 4 only):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon/text gap, error-marker separation |
| sm | 8px | Label-to-input and compact control gaps |
| md | 16px | Default card padding on mobile, form-field groups |
| lg | 24px | Card padding at tablet/desktop, related control groups |
| xl | 32px | Section gaps and normal page gutters at desktop |
| 2xl | 48px | Separation between page heading and independent content block |
| 3xl | 64px | Top/bottom breathing room on uncluttered auth pages |

Exceptions: interactive controls, menu items, and dialog actions have a 44px minimum hit area; one-pixel borders are visual rules, not spacing tokens.

---

## Typography

Use exactly these four sizes and two weights. Do not introduce display-style type, all-caps labels, or a third weight.

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body, inputs, buttons, table values | 16px | 400 | 1.5 |
| Labels, status labels, table headings, helper labels | 14px | 600 | 1.5 |
| Section heading and dialog title | 20px | 600 | 1.2 |
| Page title | 28px | 600 | 1.2 |

Use 14px/400 for secondary supporting text only; its foreground must still meet 4.5:1 contrast on its surface. Long prose, such as recovery instructions and an applicant-safe rejection reason, wraps rather than truncates.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#F8FAFC` | Page background and quiet status/recovery regions |
| Secondary (30%) | `#FFFFFF` | Header, cards, tables, form surfaces, and dialogs; separate from the dominant surface with `#CBD5E1` borders |
| Accent (10%) | `#1D4ED8` | Primary buttons, text links, active account-menu item, selected requested-role control, and the visible keyboard focus ring |
| Destructive | `#B91C1C` | Reject-application confirmation and destructive-action emphasis only |

Supporting semantic colours are `#166534` for confirmed/successful states and `#B45309` for pending/warning states. Pair every status colour with its text label and, where shown, a shape/border; never use a coloured dot as the only status signal. Primary button text is `#FFFFFF`; default text is `#172033`.

Accent reserved for: the five specific affordances listed in the Accent row. It is not a generic decoration or a replacement for status semantics.

---

## Layout and Responsive Contract

| Surface group | Desktop and tablet | Mobile |
|---------------|--------------------|--------|
| Public auth, confirmation, reset, MFA | One centred card, maximum readable content width 640px; 32px page gutter; 24px card padding. | Full-width single column with 16px gutter/card padding; no horizontal scroll. |
| Settings, application status, restricted access | A 720px content column below the authenticated header. | Same order and full-width controls; metadata rows stack label above value. |
| Admin pending applications | 1120px maximum content width; labelled table with Name, Email, Requested role, Submitted, and an explicit Open action. | At below 768px, replace table rows with labelled cards containing those same values and an Open application link; never force horizontal page scrolling. |
| Admin application detail | 720px detail card, decision controls after the immutable application facts, then a return action. | One column; decision buttons stack full width in the same order. |

The authenticated header contains the text wordmark at left and a single account-menu button at right. The menu groups Settings and Sign out; it does not expose role, approval, or administrator-management changes. Public auth pages show only the wordmark and any context-appropriate sign-in/registration link. The header is not sticky on mobile, so it cannot cover a focused field.

At 375px, inputs and primary buttons are full width; at 768px, paired non-destructive actions may sit in one row; at 1024px and above, retain the bounded content widths above. Keep normal text wrapping, do not ellipsize email addresses or rejection reasons, and allow the account-menu label and user name to wrap within its menu rather than overflow its viewport.

The primary visual anchor on every account/auth screen is the top-of-card page title (`h1`) and its one-sentence context; it is the first item after the wordmark/header and before alerts, fields, or actions. Reading order is fixed: header/wordmark, `h1` and context, status or error summary, required form or authorised facts, primary action, then secondary navigation/recovery links. The settings page follows header, `h1`, editable full-name section with `Save changes`, read-only account metadata, then the separate password section with `Change password`. Admin detail follows header, `h1`, application facts, decision controls, then return navigation. Do not add a hero, image, or parallel content column that competes with this anchor.

---

## Surface and Component Contracts

| Surface | Required content and interaction |
|---------|----------------------------------|
| Register | One labelled form: Full name, Email address, Password, and a required Student/Professor radio group. There is no administrator option. Submit is `Create account` / `Creating account…`; success goes to confirmation/status context and never claims approved access. |
| Confirmation waiting | Explain that email confirmation and application approval are separate. `Resend confirmation email` / `Resending confirmation email…` becomes disabled after a successful request and visibly states `Available in {server-provided remaining time}`; do not invent or hard-code a cooldown duration. |
| Sign in | Labelled Email address and Password fields, `Sign in` / `Signing in…` submit, `Forgot password?` link, and a registration link. Successful approved user sign-in opens the assigned role home with the approval confirmation; a password-only administrator proceeds only to MFA setup/challenge. |
| Application status | Show requested role and a labelled status: Pending review, Rejected, or Approved. Pending includes the next-step explanation and `Refresh status` / `Refreshing status…`; rejected shows only the applicant-safe reason as plain text; an already open card that becomes approved shows `Approved` and `Continue`. |
| Password request/reset | Request form has Email address and `Send reset link` / `Sending reset link…`. Its success response is account-enumeration-safe: `If an account matches this email, we sent a password reset link.` A valid reset form accepts a new password and confirmation with `Update password` / `Updating password…`, then returns to sign-in with `Password updated. Sign in with your new password.` |
| Invalid or expired reset link | Dedicated page titled `This password reset link cannot be used` with the explanation `It may be invalid or expired. Request a new link to continue.` and a `Request a new link` / `Requesting a new link…` button. It never renders a password form. |
| Settings | One page with an editable Full name form and explicit `Save changes` / `Saving changes…`. Email address, role, and approval status are read-only text, not disabled inputs. A separate password-change section submits `Change password` / `Changing password…`. Field errors appear beside their field; a confirmed save is announced without implying a security or role change. |
| Account menu and sign-out | A button with an accessible name, visible focus ring, and expanded state opens Settings and `Sign out`. Sign-out starts immediately after selection; while pending the action reads `Signing out…`. Only a confirmed server revocation may redirect to sign-in and announce success. On failure, remain on the current page, show `We could not confirm sign-out. You are still signed in. Try again.`, and provide `Retry sign-out` / `Retrying sign-out…`. |
| Session-expired transition | Redirect directly to sign-in and put focus on its page title. Display `Your session expired. Sign in again.` If a settings full-name edit was unsaved, append `Unsaved name changes were discarded.` Password entries are cleared and never persisted. After sign-in, reload the saved profile value. |
| Restricted account | Dedicated page titled `This account cannot access approved features` with a status-specific, non-diagnostic explanation. Offer only permitted actions: application-status link when available, `Request password reset`, and `Sign out`; do not render a role-home or administrator link. |
| Admin TOTP enrolment | Guided numbered steps: scan QR code, or use the visibly available manual setup key, then verify it. The setup key is in a selectable monospace field with a labelled `Copy setup key` button; show a copy-result message without logging or persisting the secret. `Verify code` / `Verifying code…` is the submit action; `Continue` stays unavailable until the code is verified. |
| Admin TOTP challenge | Dedicated page before administrator functions. One labelled `Authenticator code` input supports typed or pasted values, uses numeric input mode and one-time-code autocomplete, and does not auto-submit. `Verify code` / `Verifying code…` is the only completion action. An expandable `Lost your authenticator?` section explains the owner-led, in-person university-ID and account-email check, says no ID copy is retained, and makes clear there is no self-service factor reset. |
| Pending-applications collection | Loading state is a five-row text skeleton with preserved column/card labels. Empty state states `No applications are waiting for review.` Populate with only authorised fields. Each row/card has one clear `Open application` action. |
| Application detail and decision | Show applicant name, requested role, and submitted date. `Approve application` opens a confirmation dialog naming the applicant and requested role; its confirm/pending labels are `Approve application` / `Approving application…`. `Reject application` requires an applicant-safe written reason and a confirmation dialog; its confirm/pending labels are `Reject application` / `Rejecting application…`. Disable decision controls while saving. If another decision already committed, show its read-only status/reason, `This application was already decided. No changes were made.`, and no mutable controls. A successful decision announces confirmation and returns to the pending collection, where the processed item is absent. |

All user-supplied or administrator-written text is rendered as text, never HTML or Markdown. The client must treat the screen state as presentation only: every submission and protected read independently enforces the verified credential, current access/session, ownership, role, and applicable administrator MFA described in [System design](../../../docs/SYSTEM_DESIGN.md#protected-operation-boundary).

---

## Interaction, Accessibility, and Motion

- Use native `form`, `label`, `input`, `button`, `fieldset`/`legend`, `table`, `details`/`summary`, and link semantics before custom roles. Every visible label has a programmatic name; password managers and paste remain available for password and TOTP inputs.
- On submit failure, retain non-secret entries, show a focusable summary at the top of the form, move focus to that summary once, link summary items to invalid fields, and retain adjacent field errors with `aria-describedby`. Password values are cleared on expiry, reset-link failure, successful password change, and any navigation away from their active form.
- Expected request failures use a concise alert region and a retry only where repeating is safe. Never expose raw provider errors, recovery tokens, TOTP values, email-provider setup, approval audit data, or an unauthorised account's information. Where the server supplies a safe request reference, place it after the recovery sentence.
- Buttons expose pending state with an unchanged layout and are disabled only while their own request is in flight, except for the server-timed confirmation-resend cooldown. Status refresh retains the existing status while loading; it neither auto-polls nor promises that an approval decision occurred.
- The account menu opens with Enter/Space, supports Escape to close and restore focus, and has a visible `aria-expanded` state. Dialogs move focus to their title, trap Tab while open, close with Escape unless saving, restore focus to their opener, and make the least-destructive action visually secondary.
- The administrator table has table headers and a caption. Mobile cards repeat their field labels, so a visual table header is never the sole source of meaning. Date values use the user's locale at implementation time; this contract does not prescribe a date format.
- Each route has a unique descriptive document title and one page-title `h1`. After route transitions, move keyboard focus to that `h1` or the form error summary. This supports the installed Next route announcer rather than relying on a URL change alone.
- Do not use auto-rotating content, decorative loading animation, or layout-shifting transitions. A 150ms opacity/colour feedback is optional for hover/focus/pressed states; under `prefers-reduced-motion: reduce`, remove that transition and show the final state immediately.
- Maintain WCAG 2.2 AA contrast: 4.5:1 for normal text and 3:1 for controls, focus indicators, and borders that convey state. Focus indicators use a 2px Accent outline with a 2px offset and are never clipped by cards, menus, or dialogs.

---

## State Transitions and Feedback

| Trigger | Required visible result | Guardrail |
|---------|-------------------------|-----------|
| Registration accepted | Confirmation/application-status context with Pending review and next steps | Never show a role home or administrator access from public registration. |
| Confirmation resent | Button cooldown begins using the server-provided remaining duration | A delivery/setup failure receives the normal safe error state; never expose SMTP/provider diagnostics. |
| Applicant manually refreshes | Existing status remains until the response resolves; then render Pending, Rejected, or Approved + Continue | No automatic polling and no approval-success claim before the response. |
| Approved user signs in | Role home plus one confirmation notice | The protected home independently checks verified approved active access. |
| Password reset succeeds | Sign-in page with new-password confirmation | Old password must no longer be presented as usable; recovery screen is gone. |
| Invalid/expired reset authorisation | Dedicated invalid/expired-link page | No password fields or recovery-token details are displayed. |
| TOTP setup/challenge fails | Inline error beside the single code field and safe retry | No administrator function appears until verified MFA/AAL2. |
| Lost authenticator | Expanded owner-recovery instructions only | Factor reset action remains unavailable until [OI-004](../../../OPEN_ITEMS.md#oi-004) proves all-session revocation and independent pre-reset absence. |
| Admin decision saves | Return to pending collection; show one success announcement | If the record changed concurrently, preserve the committed decision in read-only detail view. |
| Current-device sign-out fails | Current screen remains; Retry is offered | Do not clear the local session, redirect, or claim sign-out success until revocation is confirmed. |
| Access changes or session expires | Restricted page or sign-in page as applicable | UI routing is not authorisation; the next protected operation must fail if access/session is no longer valid. |

---

## Copywriting Contract

| Element | Copy |
|---------|------|
| Registration submit | `Create account` / `Creating account…` |
| Sign-in submit | `Sign in` / `Signing in…` |
| Confirmation resend | `Resend confirmation email` / `Resending confirmation email…` |
| Status refresh | `Refresh status` / `Refreshing status…` |
| Password request | `Send reset link` / `Sending reset link…` |
| Password re-request | `Request a new link` / `Requesting a new link…` |
| Password update | `Update password` / `Updating password…` |
| Profile submit | `Save changes` / `Saving changes…` |
| Password-change submit | `Change password` / `Changing password…` |
| MFA submit | `Verify code` / `Verifying code…` |
| Application decision | `Approve application` / `Approving application…`; `Reject application` / `Rejecting application…` |
| Sign-out | `Sign out` / `Signing out…` |
| Sign-out retry | `Retry sign-out` / `Retrying sign-out…` |
| Pending state | `Your {requested role} application is pending review. We’ll let you know when a decision is available.` |
| Approved status card | `Your application is approved. You can continue to your {role} home.` |
| Rejected status | `Your application was not approved.` Follow with the administrator’s applicant-safe reason as plain text. |
| Empty state heading | `No applications are waiting for review.` |
| Empty state body | `New student and professor applications will appear here when they are submitted.` |
| Form validation summary | `There is a problem with your submission. Review the highlighted fields.` |
| General recoverable error | `We couldn’t complete that request. No changes were confirmed. Try again.` |
| Restricted-access state | `This account cannot access approved features. Use one of the available account actions below.` |
| Destructive confirmation | Reject application: `Reject {applicant name}'s {requested role} application? The applicant will see the reason you provide.` |
| Sign-out failure | `We could not confirm sign-out. You are still signed in. Try again.` |

---

## UI Considerations

The user confirmed the proposed kind additions, then explicitly specified all eight state rules and the four count-related dismissals. The compiled GSD UI-consideration probe validated 22 surfaces and 136 applicable element/state pairs: **132 resolved with explicit criteria, 4 dismissed with reasons, 0 backstop, 0 unresolved, 0 unclassified**. These are approved design requirements, not implemented or tested outcomes.

### Confirmed surface kinds

Kinds: F = form, C = list-collection, N = navigation, M = media, I = interactive-control, T = static-content. The confirmed override retains detected kinds plus user-approved additions; descriptive overmatches do not create new forms, lists or features.

| ID | Surface | Confirmed kinds |
|----|---------|-----------------|
| E01 | Registration | F, I, T |
| E02 | Email confirmation | F, I, T |
| E03 | Sign-in | F, I, N, T |
| E04 | Application status | C, T, I, N |
| E05 | Password reset request | F, I, T |
| E06 | Password reset form | F, I, T |
| E07 | Invalid reset link | F, I, N, T |
| E08 | Settings profile | F, I, T |
| E09 | Settings account facts | F, T |
| E10 | Settings password | F, I, T |
| E11 | Header, account menu, sign-out | N, I, T |
| E12 | Session-expiry notice | F, T |
| E13 | Restricted account | F, N, I, T |
| E14 | TOTP setup | F, C, I, T, M |
| E15 | TOTP challenge | F, I, T |
| E16 | Lost-authenticator help | F, T, I |
| E17 | Pending applications | F, C, T, N, I |
| E18 | Application detail | I, T |
| E19 | Approval confirmation | C, I, T |
| E20 | Rejection form and confirmation | I, T, F |
| E21 | Approved role home | N, T |
| E22 | Shared title and page structure | F, C, N, T, I |

### Explicit state requirements

Each row applies to every listed surface/category pair. Empty and error messages reference the [Copywriting Contract](#copywriting-contract); their wording remains owned there.

| Category | Surface IDs | Status | Required truth |
|----------|-------------|--------|----------------|
| empty | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E12, E13, E14, E15, E16, E17, E19, E20, E22 | resolved — explicit | Blank editable forms retain visible labels and helper text; settings load the saved name. The pending-applications collection uses the Empty state heading/body in the Copywriting Contract. Missing required account or application data shows the safe error state and does not grant access or enable a decision. Static notices retain their prescribed content. When a valid TOTP setup key is available but the QR image is absent, the manual key remains usable. |
| loading | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E11, E12, E13, E14, E15, E16, E17, E18, E19, E20, E21, E22 | resolved — explicit | Each submitted action uses its action-specific pending label from the Copywriting Contract and prevents duplicate submission while in flight. Status refresh retains the last confirmed status. Initial protected-data loads use labelled skeletons; the pending queue uses its specified five-row skeleton. Static notices/help remain readable. Unconfirmed data, approval, navigation, or sign-out is never presented as successful. |
| error | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E11, E12, E13, E14, E15, E16, E17, E18, E19, E20, E21, E22 | resolved — explicit | Form failures show adjacent linked field errors and a focusable summary as defined in Interaction, Accessibility, and Motion; operation failures use the safe error copy and offer retry only where repeating is safe. Failed sign-out stays on the current page until revocation is confirmed. If only the QR image fails, the valid manual setup key remains available. Missing authorisation or required facts prevents protected content and decisions; the restricted/expired-session flows apply. Lost-authenticator help never exposes an unproven reset action. |
| populated | E04, E14, E17, E19, E22 | resolved — explicit | The application-status card shows only the current applicant-safe role/status/reason and its permitted action; TOTP setup shows the fixed guided steps, QR and manual key; pending applications show authorised labelled table rows or mobile cards; an approval dialog names the one applicant and requested role. Shared page structure retains its declared reading order. Do not add future dashboard content. |
| partial | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E12, E13, E14, E15, E16, E17, E19, E20, E22 | resolved — explicit | After validation failure, retain entered non-secret form values with field-specific errors. Password and TOTP values are never persisted as drafts. Incomplete required account/application facts do not become invented roles, statuses, or actionable decisions; use the safe error state. Static notices keep their fixed instructions rather than rendering incomplete forms. Session expiry discards unsaved name changes and reloads the saved profile after sign-in. |
| overflow | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E11, E12, E13, E14, E15, E16, E17, E18, E19, E20, E21, E22 | resolved — explicit | Content wraps within the declared bounded layout without horizontal page scrolling. Pending-application tables become labelled mobile cards. Menus and dialogs may scroll within the viewport without clipping keyboard focus. QR images fit their container square and uncropped; the manual setup key remains selectable and copyable. |
| zero-one-many | E17 | resolved — explicit | The pending-applications collection shows the Copywriting Contract empty state at zero, one complete labelled row/card at one, and the same labelled structure in normal vertical document flow at many. |
| long-text | E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E11, E12, E13, E14, E15, E16, E17, E18, E19, E20, E21, E22 | resolved — explicit | Read-only names, email addresses, applicant-safe reasons, headings and instructions remain fully readable through wrapping/reflow without ellipses. Native single-line inputs may scroll internally instead of expanding the page. Manual setup keys remain selectable and copyable; menus, dialogs and controls reflow without hiding their accessible labels. |

### Dismissed count considerations

| Surface | Category | Status | Reason |
|---------|----------|--------|--------|
| E04 — Application status | zero-one-many | dismissed | The application-status card represents one current application, not a variable collection; its pending/rejected/approved states are specified separately. |
| E14 — TOTP setup | zero-one-many | dismissed | TOTP setup uses fixed guided steps and one factor setup, not a variable collection; loading/failure/QR fallback are specified separately. |
| E19 — Approval confirmation | zero-one-many | dismissed | Approval confirmation concerns exactly one named applicant and role, not a variable collection. |
| E22 — Shared title and page structure | zero-one-many | dismissed | Shared page structure defines a fixed reading order; any actual collection is covered by its own surface. |

Accessibility, current access/session checks, administrator MFA, and recovery ordering remain governed by the preceding contracts and their owning sources. This finite probe does not establish runtime accessibility, SMTP delivery, or MFA recovery evidence.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| none | none | not applicable; no third-party registry or block is permitted by this Phase 1 contract |

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS
- [x] Dimension 7 Inventory Provenance: PASS — not applicable because Tool is none and the Component Inventory section is intentionally omitted.

**Approval:** approved — independent checker passed all 7 dimensions; user confirmed surface kinds and state requirements. Implementation and runtime verification remain pending.
