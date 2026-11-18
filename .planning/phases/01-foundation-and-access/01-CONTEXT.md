# Phase 1: Foundation and access - Context

**Gathered:** 2026-11-18 (Asia/Manila)
**Status:** Ready for planning

<domain>
## Phase Boundary

Applicants and approved users can securely access their permitted account and profile workflows. Phase 1 owns FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-04, FR-AUTH-05, FR-AUTH-06, and FR-ROLE-04: registration and application status, administrator decisions and trusted provisioning, verified sign-in and administrator TOTP MFA, password recovery/change, current-device sign-out, and permitted profile changes.

The complete acceptance criteria remain in `docs/REQUIREMENTS.md`. The phase's milestone gates remain in `.planning/ROADMAP.md` and `OPEN_ITEMS.md`. Course, diagnostic, learning-path, and later account/content-management capabilities retain their existing phase ownership.

This context records the user's choices for research and planning. No implementation, hosted setup, live delivery, security acceptance, or educational evaluation was established by this discussion.

### Existing constraints carried forward

- Registration creates one linked profile and a pending student/professor application. Requested roles and editable profiles cannot grant an approved role or administrator access.
- Email verification and administrator approval are separate requirements. Approved-role operations require verified identity and current approved, active access. Confirmed applicants retain the limited application-status flow.
- Supabase Auth owns credentials, recovery authorisations, sessions, and factors. Application profiles and ordinary logs must not store passwords, recovery tokens, or TOTP secrets.
- Administrator operations require current administrator access and verified TOTP at `aal2`. A password-only administrator session may enter only the permitted setup/challenge flows.
- Protected server/data/file operations check verified authentication, current access, ownership, applicable MFA, and the live Auth session. UI routing and session refresh do not establish these checks.
- Current-device sign-out must revoke that session before completion is reported. Administrative actions retain protected audit records; repeats and conflicting decisions preserve committed records.
- Saved records and account history follow `docs/DATA_MODEL.md`. The discarded input in D-27 is an unsaved edit; saved profile values remain preserved.
- Hosted migration/permission/integration tests use `eCSkwela-test` with isolated fixtures. Development/demo use `eCSkwela`; no local Supabase/Docker stack is authorised.
- Read the project standards and relevant installed Next.js guides before writing code. Source-document governance remains in `AGENTS.md`.

</domain>

<decisions>
## Implementation Decisions

All 33 answers retain their checkpoint identifiers. D-10, D-12, and D-15 are user-reported setup conditions, tagged informational; they are not completed implementation or acceptance claims.

### Applicant journey

- **D-01:** Single form with full name, email, password, and requested student/professor role.
- **D-02:** Status card showing the requested role, Pending review, and a short explanation of what happens next.
- **D-03:** Rejection status and a short administrator-written reason intended for the applicant. This does not grant access to internal audit or review records.
- **D-04:** Student or professor home page with approval confirmation, subject to verified identity and current approved, active access.

### Administrator workflow

- **D-05:** Use a table showing names, emails, requested roles, and submission dates. Open an application detail view to approve or reject it.
- **D-06:** Show the applicant's name and requested role and require confirmation before saving approval.
- **D-07:** The project owner handles recovery manually through trusted setup after verifying the administrator's identity. Administrative access still requires TOTP after recovery.
- **D-08:** In person: check the university ID and confirm the account email without retaining an ID copy.
- **D-09:** Immediately after the owner verifies the recovery request, revoke all sessions, then reset the factor. Require fresh sign-in and TOTP enrolment before administrative access resumes.

### Confirmation and recovery emails

- **D-10:** [informational] No email setup yet.
- **D-11:** Resend's free plan through Supabase custom SMTP, requiring a verified sender domain controlled by the project.
- **D-12:** [informational] No. A sender domain still needs to be arranged.
- **D-13:** Return to the sign-in page with confirmation and require sign-in with the new password.
- **D-14:** No additional spend. Find a domain available at no cost and keep email setup open if none is suitable. No paid domain registration, renewal, or service upgrade is authorised.
- **D-15:** [informational] Not yet, but the user can apply. A GitHub Student Developer Pack domain offer is a possible route, conditional on approval, eligibility, successful redemption, suitable DNS control, and no added cost. No benefit or domain has been obtained.
- **D-16:** Provide a resend button on the confirmation screen with a visible cooldown. No specific cooldown duration was chosen.
- **D-17:** A dedicated recovery page explaining the problem and offering a button to request a fresh link.

### Account screens and profiles

- **D-18:** Clean academic: light backgrounds, restrained colour accents, and simple form cards.
- **D-19:** Use an account menu in the header that groups the account actions together.
- **D-20:** One settings page with editable full name, read-only email/role/approval status, and a separate password-change section.
- **D-21:** Use an explicit Save changes button, validate on submission, show errors beside the field, and confirm successful saves.

### Administrator MFA setup and sign-in

- **D-22:** Use a guided flow explaining each step, showing a QR code and manual setup key, and verifying a code before continuing.
- **D-23:** Use one labelled field supporting typing or pasting the code.
- **D-24:** Use a dedicated verification page before opening administrator functions.
- **D-25:** Provide an expandable Lost your authenticator? section on the verification page explaining the agreed project-owner recovery procedure, including the in-person checks before reset.

### Session expiry and access restrictions

- **D-26:** Go directly to the sign-in page with an explanation that the session expired and ask the user to sign in again.
- **D-27:** Discard the unsaved edit with a clear notice and reload the saved name. Do not store password-field values as drafts.
- **D-28:** Show a dedicated restricted-account page explaining the restriction and providing permitted recovery and sign-out actions. This grants no approved-role access.
- **D-29:** Stay on the current page, explain that sign-out could not be confirmed, and offer Retry. Do not report success until session revocation is confirmed.

### Application status updates

- **D-30:** Use a manual Refresh status button so the applicant chooses when to recheck.
- **D-31:** Show Approved and a Continue button to the role home page. This applies to an already-open status card; the earlier decision to open the role home page on the next approved sign-in still applies.
- **D-32:** Stay on the detail page, show the existing decision as read-only, and explain that the application was already decided. Preserve the existing decision.
- **D-33:** Return to the pending-applications table with confirmation and remove the processed application from the pending list.

### the agent's Discretion

No product choices were explicitly delegated during this discussion. Research and planning may resolve implementation details within the approved architecture, standards, and decisions. No specific resend cooldown duration, new dependency, paid service, or additional product capability was approved here.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.** Paths are relative to the repository root.

### Scope, acceptance, and governance

- `AGENTS.md` — project instructions, installed Next.js guide requirement, and source-document approval rules.
- `GOALS.md` — prototype scope and completion/evidence expectations.
- `.planning/PROJECT.md` — project context, constraints, and locked ADR index.
- `.planning/ROADMAP.md` — Phase 1 boundary, success criteria, dependencies, and milestone gates.
- `.planning/REQUIREMENTS.md` — phase traceability; owning source acceptance remains authoritative.
- `docs/REQUIREMENTS.md` — full FR-AUTH-01–06 and FR-ROLE-04 criteria, plus applicable security, accessibility, and maintainability obligations.
- `OPEN_ITEMS.md` — sole outstanding-work register; apply OI-003, OI-004, OI-013–015, OI-022, and OI-023 at their stated milestones. OI-006 governs any later proposal for additional service cost.

### Architecture, records, and workflows

- `ARCHITECTURE.md` — shared rule owners and trust boundaries.
- `docs/DATA_MODEL.md` — registration fields; separate profile, application, and access records; constraints, migrations, audit, and retention.
- `docs/SYSTEM_DESIGN.md` — protected operations, confirmation/recovery, MFA, live-session checks, sign-out, atomic operations, and errors.
- `docs/TECH_STACK.md` — approved library responsibilities, hosted targets, and free-allocation constraints.
- `docs/adr/ADR-001-nextjs-modular-monolith.md` — presentation/backend boundaries in the existing Next.js application.
- `docs/adr/ADR-003-supabase-managed-platform.md` — Supabase platform responsibilities and application-owned approval/permissions.
- `docs/adr/ADR-004-one-profile-per-auth-identity.md` — one profile per identity and separate application/access history.
- `docs/adr/ADR-008-check-current-access-per-operation.md` — current access, live session, and applicable MFA at every protected operation.
- `docs/adr/ADR-010-hosted-isolated-test-project.md` — isolated hosted testing and fixture separation.

### Standards

- `docs/standards/TYPESCRIPT.md` — strict types, runtime validation, and import conventions.
- `docs/standards/CODING_STANDARDS.md` — modules, access boundaries, errors, and accessibility.
- `docs/standards/TESTING.md` — current checks, pending test-tool setup, isolation, and critical behavioural coverage.
- `docs/standards/GIT_WORKFLOW.md` — preserve unrelated work; stage, verify, and commit scoped changes.

### External email/domain references

These primary sources informed the email discussion. Recheck their current requirements, quotas, offer terms, and eligibility before setup; no successful redemption or configured service is implied.

- https://supabase.com/docs/guides/auth/auth-smtp — The default sender is restricted to project team addresses; custom SMTP is required for general applicant delivery.
- https://resend.com/docs/send-with-supabase-smtp — Resend supports Supabase custom SMTP and requires a verified domain.
- https://resend.com/docs/dashboard/domains/introduction — A sender must control and verify the sending domain.
- https://resend.com/pricing — A free plan is advertised. Quotas and pricing need rechecking before setup; no paid upgrade or overage is authorised.
- https://education.github.com/pack — The pack lists a one-year .me domain offer from Namecheap and selected domain offers from Name.com. Eligibility, redemption, DNS suitability, and renewal terms remain unverified for this user.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `src/lib/supabase/client.ts` — existing browser Supabase client factory.
- `src/lib/supabase/server.ts` — existing cookie-aware server Supabase client factory.
- `src/proxy.ts` — existing session/claims refresh integration. The scout did not establish current application authorisation or live-session enforcement.
- `src/app/layout.tsx` and `src/styles/globals.css` — existing layout/style integration points. The starter layout uses Geist.
- `src/app/page.tsx` — starter home content where the application entry experience can connect.

### Established Patterns

- Next.js App Router, React, strict TypeScript, and Tailwind are already present. Follow the existing module/import conventions and approved rule owners.
- `package.json` already includes the Supabase libraries. Their installed presence is not evidence that the approved SSR/credential/access responsibilities are composed correctly.
- The source testing standard records approved but unconfigured behavioural tooling. Static checks alone cannot establish authentication, concurrency, revocation, or accessibility acceptance.

### Integration Points

- Connect account, application-status, and MFA screens through the existing application routes/layout and approved shared backend rules.
- Implement the matching record constraints and access boundaries through versioned migrations and scoped transactional operations under the owning data model.
- Configure the selected Auth SMTP transport in Supabase. Live provider/domain setup remains a prerequisite to delivery verification.
- Keep the limited identity/status/setup flows within their permitted access; none grants approved-role or administrator functions by displaying a page.

</code_context>

<specifics>
## Specific Ideas

The user chose a clean academic visual direction without supplying an external visual reference. Exact colours, spacing, and route names were not selected.

D-04 and D-31 cover different entry points: the next approved sign-in opens the role home page with confirmation; an applicant already viewing their status card sees Approved and Continue after refreshing.

D-07–09 define lost-authenticator recovery through manual trusted setup. They do not create a public factor-reset function or replace the validated password-recovery authorisation. Implementation must preserve the required access, revocation, secret-handling, and audit boundaries.

### Milestone handling

- OI-003: Resend's free SMTP arrangement is chosen, but the user reported no existing email setup or DNS-controlled domain. GitHub Education approval and domain redemption are conditional possibilities. Obtain a suitable no-cost domain, verify DNS/sender control, configure the intended hosted environments, and establish delivery evidence before affected email authentication can be accepted. Independent implementation can proceed under the source milestones.
- D-14 authorises no additional spend. Do not incur paid domain registration/renewal, provider upgrades, or overages. If no suitable no-cost arrangement is available, preserve the source gate and surface the dependency.
- OI-004: The user selected an in-person, owner-led recovery procedure. Operational setup, session/factor handling, protected audit behaviour, and verification are still required before affected MFA recovery is complete.
- OI-013–015, OI-022, and OI-023 retain their source-defined integration, persistence, testing, reproducibility, and hosted-readiness prerequisites. No register status changes are made by this context.

### Owning-source alignment

The user supplied `APPROVE DOC UPDATE` on 2026-11-18. The approved source updates record the Resend/free-only sender arrangement in `docs/TECH_STACK.md` and `docs/SYSTEM_DESIGN.md`, the selected MFA recovery procedure in `docs/SYSTEM_DESIGN.md`, and the chosen resolutions and remaining milestones in OI-003/OI-004 in `OPEN_ITEMS.md`. Keep outstanding-work status in that sole register. These updates establish no implementation, live setup, or acceptance evidence; the register's remaining gates still apply.

</specifics>

<deferred>
## Deferred Ideas

None — the discussion stayed within Phase 1 scope. Sender-domain setup remains governed by the Phase 1 OI-003 milestone.

</deferred>

---

*Phase: 01-foundation-and-access*
*Context gathered: 2026-11-18*

