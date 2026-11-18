# Phase 1: Foundation and access - Discussion Log

> **Audit trail only.** Do not use this as input to planning, research, or execution agents. Decisions are captured in [01-CONTEXT.md](01-CONTEXT.md); this log retains the alternatives and selections.

**Date:** 2026-11-18 (Asia/Manila)
**Phase:** 01-foundation-and-access
**Areas discussed:** Applicant journey; Administrator workflow; Confirmation and recovery emails; Account screens and profiles; Administrator MFA setup and sign-in; Session expiry and access restrictions; Application status updates
**Recorded answers:** 33

## Discussion controls and storage

| Point | Options or action | User selection |
| --- | --- | --- |
| Initial area selection | Applicant journey; administrator workflow; confirmation/recovery emails; account screens/profiles | All four. |
| Applicant journey complete | Next area; More questions | Next area. |
| GSD storage correction | The user requested placing the removed scratchpad content in the appropriate GSD workflow location. | Captured work was moved to the phase discussion checkpoint; the scratchpad was removed. |
| First four administrator questions | More questions to settle recovery session handling; Next area leaving that detail open | More questions; after selecting immediate session revocation, Next area. |
| First four email questions | Next area; More questions | More questions. |
| Eight email questions complete | Next area; More questions | Next area. |
| Initial four areas reviewed | Ready for context; Explore more gray areas | Explore more gray areas. |
| Additional area selection | MFA setup/sign-in; session expiry/restrictions; application status updates | All three. |
| MFA setup/sign-in complete | Next area; More questions | Next area. |
| Session expiry/restrictions complete | Next area; More questions | Next area. |
| Final seven-area review | Ready for context; Explore more gray areas | Ready for context: create the GSD context and discussion log. |

Numeric selections below preserve the presented option order. Captured outcomes include the associated access and setup conditions; they do not claim implementation or verification.

---

## Applicant journey

### D-01: How should registration be presented?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Single form: all required registration fields together (recommended). | ✓ |
| 2 | Role first: choose student or professor, then complete the form. |  |

**User's choice:** 1. Single form: all required registration fields together (recommended).

**Captured outcome:** Single form with full name, email, password, and requested student/professor role.

### D-02: What should verified applicants see while awaiting approval?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Status card: requested role, Pending review, and next-step explanation (recommended). | ✓ |
| 2 | Checklist: Email verified and Administrator approval pending as separate steps. |  |

**User's choice:** 1. Status card: requested role, Pending review, and next-step explanation (recommended).

**Captured outcome:** Status card showing the requested role, Pending review, and a short explanation of what happens next.

### D-03: What should the status card show after rejection?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Applicant-facing explanation: rejection status and a short reason written by the administrator for the applicant (recommended). | ✓ |
| 2 | Standard message: rejection status and a generic explanation, with review notes kept private. |  |

**User's choice:** 1. Applicant-facing explanation: rejection status and a short reason written by the administrator for the applicant (recommended).

**Captured outcome:** Rejection status and a short administrator-written reason intended for the applicant. This does not grant access to internal audit or review records.

### D-04: After approval, where should their next sign-in lead?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Role home page: student or professor home page with approval confirmation (recommended). | ✓ |
| 2 | Application status page: Approved with a button to enter the role home page. |  |

**User's choice:** 1. Role home page: student or professor home page with approval confirmation (recommended).

**Captured outcome:** Student or professor home page with approval confirmation, subject to verified identity and current approved, active access.

---

## Administrator workflow

### D-05: How should administrators review pending applications?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Table with a detail view (recommended). | ✓ |
| 2 | One application at a time in a review card. |  |

**User's choice:** 1. Table with a detail view (recommended).

**Captured outcome:** Use a table showing names, emails, requested roles, and submission dates. Open an application detail view to approve or reject it.

### D-06: How should approval work?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Confirm before approving (recommended). | ✓ |
| 2 | Approve immediately from the application detail view. |  |

**User's choice:** 1. Confirm before approving (recommended).

**Captured outcome:** Show the applicant's name and requested role and require confirmation before saving approval.

### D-07: If an administrator loses their authenticator, who should authorise recovery?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Project owner through trusted setup (recommended). | ✓ |
| 2 | Another administrator with completed MFA. |  |

**User's choice:** 1. Project owner through trusted setup (recommended).

**Captured outcome:** The project owner handles recovery manually through trusted setup after verifying the administrator's identity. Administrative access still requires TOTP after recovery.

### D-08: How should the owner verify the administrator's identity?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | In person: university ID and account email, no ID copy retained (recommended). | ✓ |
| 2 | Live video call: the same checks, no recording or ID copy retained. |  |

**User's choice:** 1. In person: university ID and account email, no ID copy retained (recommended).

**Captured outcome:** In person: check the university ID and confirm the account email without retaining an ID copy.

### D-09: When should MFA recovery sign the administrator out of all devices?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | After identity verification: revoke all sessions immediately, then reset the factor (recommended). | ✓ |
| 2 | At the factor reset: keep sessions active until reset, then revoke them all. |  |

**User's choice:** 1. After identity verification: revoke all sessions immediately, then reset the factor (recommended).

**Captured outcome:** Immediately after the owner verifies the recovery request, revoke all sessions, then reset the factor. Require fresh sign-in and TOTP enrolment before administrative access resumes.

---

## Confirmation and recovery emails

### D-10: What email setup do you already have available for eCSkwela?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Provider and sender domain ready: name both. |  |
| 2 | Partly set up: describe the provider or domain already available. |  |
| 3 | No email setup yet. | ✓ |

**User's choice:** 3. No email setup yet.

**Captured outcome:** No email setup yet.

### D-11: Which email arrangement should we plan for?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Resend's free plan with custom SMTP and a verified domain (recommended). | ✓ |
| 2 | Supabase built-in sender for temporary team testing, leaving general applicant delivery open. |  |

**User's choice:** 1. Resend's free plan with custom SMTP and a verified domain (recommended).

**Captured outcome:** Resend's free plan through Supabase custom SMTP, requiring a verified sender domain controlled by the project.

### D-12: Do you control a domain whose DNS records you can edit?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Yes: provide the domain name. |  |
| 2 | No: a sender domain still needs to be arranged. | ✓ |

**User's choice:** 2. No: a sender domain still needs to be arranged.

**Captured outcome:** No. A sender domain still needs to be arranged.

### D-13: After a successful password reset, where should the user go?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Sign-in page: confirmation and sign-in with the new password (recommended). | ✓ |
| 2 | Continue into the account after current access and required MFA checks. |  |

**User's choice:** 1. Sign-in page: confirmation and sign-in with the new password (recommended).

**Captured outcome:** Return to the sign-in page with confirmation and require sign-in with the new password.

### D-14: What spending constraint should sender-domain setup follow?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | No additional spend: find a suitable no-cost domain or keep setup open (recommended). | ✓ |
| 2 | Consider a paid domain: compare options within a user-supplied PHP budget before any purchase. |  |

**User's choice:** 1. No additional spend: find a suitable no-cost domain or keep setup open (recommended).

**Captured outcome:** No additional spend. Find a domain available at no cost and keep email setup open if none is suitable. No paid domain registration, renewal, or service upgrade is authorised.

### D-15: Do you already have approved GitHub Education student benefits?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Yes, approved. |  |
| 2 | Not yet, but I can apply. | ✓ |
| 3 | I cannot use that offer. |  |

**User's choice:** 2. Not yet, but I can apply.

**Captured outcome:** Not yet, but the user can apply. A GitHub Student Developer Pack domain offer is a possible route, conditional on approval, eligibility, successful redemption, suitable DNS control, and no added cost. No benefit or domain has been obtained.

### D-16: If a confirmation email does not arrive, how should applicants request another?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Resend on the confirmation screen with a visible cooldown (recommended). | ✓ |
| 2 | Separate resend form asking for the email again. |  |

**User's choice:** 1. Resend on the confirmation screen with a visible cooldown (recommended).

**Captured outcome:** Provide a resend button on the confirmation screen with a visible cooldown. No specific cooldown duration was chosen.

### D-17: What should users see when a confirmation or password-reset link is invalid or expired?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Dedicated recovery page with explanation and a fresh-link request button (recommended). | ✓ |
| 2 | Return to the request form with an explanation above the email field. |  |

**User's choice:** 1. Dedicated recovery page with explanation and a fresh-link request button (recommended).

**Captured outcome:** A dedicated recovery page explaining the problem and offering a button to request a fresh link.

---

## Account screens and profiles

### D-18: What visual direction should the account screens use?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Clean academic: light backgrounds, restrained colour accents, and simple form cards (recommended). | ✓ |
| 2 | Dark technical: dark backgrounds, brighter accents, and high-contrast form panels. |  |

**User's choice:** 1. Clean academic: light backgrounds, restrained colour accents, and simple form cards (recommended).

**Captured outcome:** Clean academic: light backgrounds, restrained colour accents, and simple form cards.

### D-19: How should users reach their profile, password settings, and sign-out?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Account menu in the header (recommended). | ✓ |
| 2 | Account section in a sidebar beside role navigation. |  |

**User's choice:** 1. Account menu in the header (recommended).

**Captured outcome:** Use an account menu in the header that groups the account actions together.

### D-20: How should account settings be arranged?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | One settings page with separate profile and password sections (recommended). | ✓ |
| 2 | Separate profile and password pages with the same fields and permissions. |  |

**User's choice:** 1. One settings page with separate profile and password sections (recommended).

**Captured outcome:** One settings page with editable full name, read-only email/role/approval status, and a separate password-change section.

### D-21: How should full-name edits be saved?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Save changes button with submission validation, inline errors, and save confirmation (recommended). | ✓ |
| 2 | Automatic save on field blur with saving, saved, and error states. |  |

**User's choice:** 1. Save changes button with submission validation, inline errors, and save confirmation (recommended).

**Captured outcome:** Use an explicit Save changes button, validate on submission, show errors beside the field, and confirm successful saves.

---

## Administrator MFA setup and sign-in

### D-22: How should first-time authenticator setup be presented?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Guided setup with explanations, QR code, manual key, and verification before continuing (recommended). | ✓ |
| 2 | Compact setup showing the QR code, manual key, and verification field together with expandable help. |  |

**User's choice:** 1. Guided setup with explanations, QR code, manual key, and verification before continuing (recommended).

**Captured outcome:** Use a guided flow explaining each step, showing a QR code and manual setup key, and verifying a code before continuing.

### D-23: How should administrators enter authenticator codes?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | One labelled input with typing and paste support (recommended). | ✓ |
| 2 | Separate digit boxes with automatic advance and paste support. |  |

**User's choice:** 1. One labelled input with typing and paste support (recommended).

**Captured outcome:** Use one labelled field supporting typing or pasting the code.

### D-24: After password sign-in, where should the MFA challenge appear?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Dedicated verification page (recommended). | ✓ |
| 2 | Second step on the sign-in page replacing the password form. |  |

**User's choice:** 1. Dedicated verification page (recommended).

**Captured outcome:** Use a dedicated verification page before opening administrator functions.

### D-25: Where should lost-authenticator guidance appear?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Expandable guidance on the verification page (recommended). | ✓ |
| 2 | Separate help page containing the same recovery instructions. |  |

**User's choice:** 1. Expandable guidance on the verification page (recommended).

**Captured outcome:** Provide an expandable Lost your authenticator? section on the verification page explaining the agreed project-owner recovery procedure, including the in-person checks before reset.

---

## Session expiry and access restrictions

### D-26: When a session expires on a protected page, where should the user go?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Sign-in page with a session-expired explanation (recommended). | ✓ |
| 2 | Dedicated session-expired page with an explanation and a Sign in again button. |  |

**User's choice:** 1. Sign-in page with a session-expired explanation (recommended).

**Captured outcome:** Go directly to the sign-in page with an explanation that the session expired and ask the user to sign in again.

### D-27: What should happen to an unsaved full-name edit?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Preserve the edit after the same user signs back in and require Save changes (recommended). |  |
| 2 | Discard the edit with notice and reload the saved name. | ✓ |

**User's choice:** 2. Discard the edit with notice and reload the saved name.

**Captured outcome:** Discard the unsaved edit with a clear notice and reload the saved name. Do not store password-field values as drafts.

### D-28: When a protected request is refused because the account is suspended or deactivated, where should the user land?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Restricted-account page with an explanation and permitted recovery/sign-out actions (recommended). | ✓ |
| 2 | Sign-in page with a restriction notice, sign-in, and password-recovery options. |  |

**User's choice:** 1. Restricted-account page with an explanation and permitted recovery/sign-out actions (recommended).

**Captured outcome:** Show a dedicated restricted-account page explaining the restriction and providing permitted recovery and sign-out actions. This grants no approved-role access.

### D-29: If the server cannot confirm sign-out, how should the interface respond?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Stay on the current page with an explanation and Retry (recommended). | ✓ |
| 2 | Dedicated error page with the same explanation and Retry. |  |

**User's choice:** 1. Stay on the current page with an explanation and Retry (recommended).

**Captured outcome:** Stay on the current page, explain that sign-out could not be confirmed, and offer Retry. Do not report success until session revocation is confirmed.

---

## Application status updates

### D-30: While an applicant's pending-status card is open, how should it check for a decision?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Refresh status button with applicant-initiated checks (recommended). | ✓ |
| 2 | Automatic updates while the page is open, with manual refresh as a fallback. |  |

**User's choice:** 1. Refresh status button with applicant-initiated checks (recommended).

**Captured outcome:** Use a manual Refresh status button so the applicant chooses when to recheck.

### D-31: For an applicant already viewing the status card, what should happen when a refresh shows approval?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Show Approved and Continue so the applicant enters when ready (recommended). | ✓ |
| 2 | Open the role home page automatically with approval confirmation. |  |

**User's choice:** 1. Show Approved and Continue so the applicant enters when ready (recommended).

**Captured outcome:** Show Approved and a Continue button to the role home page. This applies to an already-open status card; the earlier decision to open the role home page on the next approved sign-in still applies.

### D-32: If another administrator has already decided an application, how should a conflicting review attempt be handled?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Stay on the detail page with the current decision read-only and an explanation (recommended). | ✓ |
| 2 | Return to the table with the updated status and a notice. |  |

**User's choice:** 1. Stay on the detail page with the current decision read-only and an explanation (recommended).

**Captured outcome:** Stay on the detail page, show the existing decision as read-only, and explain that the application was already decided. Preserve the existing decision.

### D-33: After an administrator successfully approves or rejects an application, where should they go?

| Option | Description | Selected |
| --- | --- | --- |
| 1 | Pending-applications table with confirmation and the processed application removed (recommended). | ✓ |
| 2 | Stay on the detail page showing the saved decision read-only. |  |

**User's choice:** 1. Pending-applications table with confirmation and the processed application removed (recommended).

**Captured outcome:** Return to the pending-applications table with confirmation and remove the processed application from the pending list.

---

## the agent's Discretion

No product choices were explicitly delegated. Implementation details remain subject to the approved architecture, standards, and captured decisions.

## Deferred Ideas

None captured.

## Setup and evidence notes

- User-reported setup facts are retained in D-10, D-12, and D-15. The user can apply for GitHub Education benefits; no approval, domain redemption, DNS verification, SMTP setup, or delivery success was established.
- No additional paid service or domain expenditure was authorised.
- No application implementation or live acceptance testing was performed during this discussion.
- Owning documents and OPEN_ITEMS.md were not updated during the discussion. The user subsequently supplied `APPROVE DOC UPDATE` on 2026-11-18; the resulting source alignment is recorded in `01-CONTEXT.md`.

