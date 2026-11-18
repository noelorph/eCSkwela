# Phase 1: Foundation and access - Research

**Researched:** 2026-11-18
**Domain:** Next.js App Router account workflows, Supabase Auth/SSR, Postgres access boundaries
**Confidence:** MEDIUM

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

All 33 answers retain their checkpoint identifiers. D-10, D-12, and D-15 are user-reported setup conditions, tagged informational; they are not completed implementation or acceptance claims.

#### Applicant journey

- **D-01:** Single form with full name, email, password, and requested student/professor role.
- **D-02:** Status card showing the requested role, Pending review, and a short explanation of what happens next.
- **D-03:** Rejection status and a short administrator-written reason intended for the applicant. This does not grant access to internal audit or review records.
- **D-04:** Student or professor home page with approval confirmation, subject to verified identity and current approved, active access.

#### Administrator workflow

- **D-05:** Use a table showing names, emails, requested roles, and submission dates. Open an application detail view to approve or reject it.
- **D-06:** Show the applicant's name and requested role and require confirmation before saving approval.
- **D-07:** The project owner handles recovery manually through trusted setup after verifying the administrator's identity. Administrative access still requires TOTP after recovery.
- **D-08:** In person: check the university ID and confirm the account email without retaining an ID copy.
- **D-09:** Immediately after the owner verifies the recovery request, revoke all sessions, then reset the factor. Require fresh sign-in and TOTP enrolment before administrative access resumes.

#### Confirmation and recovery emails

- **D-10:** [informational] No email setup yet.
- **D-11:** Resend's free plan through Supabase custom SMTP, requiring a verified sender domain controlled by the project.
- **D-12:** [informational] No. A sender domain still needs to be arranged.
- **D-13:** Return to the sign-in page with confirmation and require sign-in with the new password.
- **D-14:** No additional spend. Find a domain available at no cost and keep email setup open if none is suitable. No paid domain registration, renewal, or service upgrade is authorised.
- **D-15:** [informational] Not yet, but the user can apply. A GitHub Student Developer Pack domain offer is a possible route, conditional on approval, eligibility, successful redemption, suitable DNS control, and no added cost. No benefit or domain has been obtained.
- **D-16:** Provide a resend button on the confirmation screen with a visible cooldown. No specific cooldown duration was chosen.
- **D-17:** A dedicated recovery page explaining the problem and offering a button to request a fresh link.

#### Account screens and profiles

- **D-18:** Clean academic: light backgrounds, restrained colour accents, and simple form cards.
- **D-19:** Use an account menu in the header that groups the account actions together.
- **D-20:** One settings page with editable full name, read-only email/role/approval status, and a separate password-change section.
- **D-21:** Use an explicit Save changes button, validate on submission, show errors beside the field, and confirm successful saves.

#### Administrator MFA setup and sign-in

- **D-22:** Use a guided flow explaining each step, showing a QR code and manual setup key, and verifying a code before continuing.
- **D-23:** Use one labelled field supporting typing or pasting the code.
- **D-24:** Use a dedicated verification page before opening administrator functions.
- **D-25:** Provide an expandable Lost your authenticator? section on the verification page explaining the agreed project-owner recovery procedure, including the in-person checks before reset.

#### Session expiry and access restrictions

- **D-26:** Go directly to the sign-in page with an explanation that the session expired and ask the user to sign in again.
- **D-27:** Discard the unsaved edit with a clear notice and reload the saved name. Do not store password-field values as drafts.
- **D-28:** Show a dedicated restricted-account page explaining the restriction and providing permitted recovery and sign-out actions. This grants no approved-role access.
- **D-29:** Stay on the current page, explain that sign-out could not be confirmed, and offer Retry. Do not report success until session revocation is confirmed.

#### Application status updates

- **D-30:** Use a manual Refresh status button so the applicant chooses when to recheck.
- **D-31:** Show Approved and a Continue button to the role home page. This applies to an already-open status card; the earlier decision to open the role home page on the next approved sign-in still applies.
- **D-32:** Stay on the detail page, show the existing decision as read-only, and explain that the application was already decided. Preserve the existing decision.
- **D-33:** Return to the pending-applications table with confirmation and remove the processed application from the pending list.

### the agent's Discretion

No product choices were explicitly delegated during this discussion. Research and planning may resolve implementation details within the approved architecture, standards, and decisions. No specific resend cooldown duration, new dependency, paid service, or additional product capability was approved here.

### Deferred Ideas (OUT OF SCOPE)

None — the discussion stayed within Phase 1 scope. Sender-domain setup remains governed by the Phase 1 OI-003 milestone.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| FR-AUTH-01 | Public student/professor registration creates a pending application, never approved/admin access. | Atomic `auth.users` trigger creates one profile, pending access, and one requested-role application. |
| FR-AUTH-02 | Administrator decides applications; applicant sees only own status. | Transactional decision operation, current-admin/AAL2 guard, append-only audit, and owner-only status RLS. |
| FR-AUTH-03 | Trusted administrator provisioning and protected role changes. | Separate protected access record and trusted server-only provisioning; no user-editable metadata/field grants access. |
| FR-AUTH-04 | Sign-in observes verified identity and current access status. | Per-operation verified credential + live `session_id` + current access guard, not page/proxy routing. |
| FR-AUTH-05 | Valid recovery/password change only. | Supabase Auth recovery callbacks and update flow; SMTP remains gated by OI-003 and lost-authenticator reset remains unavailable until OI-004 proves pre-reset all-session revocation. |
| FR-AUTH-06 | Current-device sign-out revokes the current session. | Server-side remote local-scope revoke before cookie clearing/success; live-session RLS check closes JWT-expiry window. |
| FR-ROLE-04 | A user changes only permitted profile fields. | Owner-scoped profile update policy and backend allow-list; no writable access/application fields. |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- Read installed, version-specific Next.js guidance before implementing framework APIs; retain the generated Next.js agent block.
- Keep strict TypeScript, ES modules, named exports except framework-required defaults, `import type`, runtime validation of untrusted input, and generated database types once available.
- Keep routes/UI thin; use shared business-rule owners and enforce the protected-operation boundary at every entry point. Privileged clients remain server-only.
- Follow the existing two-space/double-quote/semicolon style, kebab-case files, accessibility requirements, and error/recovery contract.
- Read the affected source requirements, architecture, system design, data model, technology stack, ADRs, and all four standards before edits.
- Documentation under `docs/` and `README.md` is read-only without a separate explicit approval; this research writes only the planning artifact.
- Use the approved hosted `eCSkwela-test` target for migration, permission, and integration testing. Do not run a local Supabase/Docker stack. [VERIFIED: docs/standards/TESTING.md:49-56]

## Summary

Phase 1 should create one shared, server-only access context used by every protected Server Component, Server Action, Route Handler, and later file boundary. `@supabase/ssr` remains responsible for cookie refresh; `@supabase/server` verifies the middleware-refreshed access token and constructs RLS-scoped or deliberately privileged clients. A verified signature is only the first gate: each protected operation must also inspect current protected application access and that JWT's `session_id` remains live. This is required to make suspension, role removal, and sign-out effective on the next operation rather than when a JWT eventually expires. [VERIFIED: docs/SYSTEM_DESIGN.md:39-47] [CITED: https://supabase.com/docs/guides/auth/sessions]

A proposed minimum schema for the first slice is `profiles`, protected `private.account_access`, `account_applications`, and `private.audit_events`, plus narrowly scoped SQL functions/RLS; these SQL object names are proposals, not verified existing database objects. Keep the three concepts separate. The authoritative model states: `"Requested role is student or professor"`, while an approved account has one active role `"student, professor, or administrator"`; it also specifies separate `"pending, approved, or rejected"` application history and `"active, suspended, or deactivated"` account state. [VERIFIED: docs/DATA_MODEL.md:28-47] [VERIFIED: docs/DATA_MODEL.md:192-200]

The installed experimental `@supabase/auth-js` API `supabase.auth.admin.mfa.deleteFactor({ userId, id })` is a documented *factor-reset candidate* that does not require the locked-out user's JWT. Its type source says: `"Deletes a factor on a user. This will log the user out of all active sessions if the deleted factor was verified."` [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] That post-delete side effect does **not** establish D-09's required order—revoking and confirming *all* sessions **before** factor reset. No inspected source established a supported user-ID-targeted all-session revoke plus confirmation mechanism that precedes the factor call. OI-004 is therefore a go/no-go research/spike gate: until that supported ordering is established and proved, keep trusted factor reset unavailable; do not mutate Auth schema or reinterpret factor deletion as an atomic compliant boundary.

**Primary recommendation:** First prove one thin end-to-end approved-user journey: a fixture user signs in, loads only their own profile through fresh access/live-session/RLS checks, explicitly saves their full name to guarded hosted Postgres, reloads to prove persistence, and is denied after session revocation. Build wider account workflows only after this vertical slice passes. Retain request references and protected administrative audit only where the owning sources require them; do not create a new cross-layer observability subsystem.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Cookie refresh and session transport | Frontend Server (SSR) | Browser / Client | SSR proxy refreshes Auth cookies; browser forms supply only untrusted input. |
| Credential signature verification | Frontend Server (SSR) | Database / Storage | Server verifies token before a context client is created; database separately refuses stale/revoked direct clients. |
| Current role/status/ownership/live-session decision | API / Backend | Database / Storage | Shared server rule owns operation policy; RLS and a narrow live-session predicate defend direct Data API access. |
| Registration/profile/application records | Database / Storage | API / Backend | A trigger/transaction enforces one profile and durable pending application; backend validates public inputs. |
| Application decisions and role provisioning | API / Backend | Database / Storage | AAL2/current-admin policy is evaluated server-side; transaction updates decision/current access/audit together. |
| TOTP enrollment, challenge, recovery reset | API / Backend | Browser / Client | Auth owns TOTP secrets/factors; factor reset stays unavailable until the D-09/OI-004 pre-reset revocation mechanism is proved. |
| Confirmation/recovery delivery | External dependency | Frontend Server (SSR) | Supabase Auth invokes configured SMTP; the app provides configured callbacks and recipient-safe UX. |
| Current-device sign-out | API / Backend | Browser / Client | Server confirms remote revocation before clearing session cookies/announcing success. |
| Administrative audit history | Database / Storage | API / Backend | Append-only protected records must be committed with sensitive decisions. |

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---|---:|---|---|
| `next` | 16.4.6 | App Router pages, Server Components, Server Actions, Route Handlers, proxy. | Installed application framework; its Server Actions guide requires treating each action as a direct untrusted POST endpoint. [VERIFIED: package.json:9-21] [VERIFIED: node_modules/next/dist/docs/01-app/02-guides/server-actions.md:200-290] |
| `@supabase/ssr` | 0.12.7 | Browser/server cookie clients and token refresh rotation. | Installed SSR integration owns cookie lifecycle; middleware refresh is required before verification. [VERIFIED: package.json:9-21] [VERIFIED: node_modules/@supabase/server/docs/ssr-frameworks.md:7-20] |
| `@supabase/server` | 1.9.2 | `verifyCredentials`, RLS context client, secret admin client. | Installed provider-supported composition layer; it is additive to SSR, not a replacement. [VERIFIED: package.json:9-21] [VERIFIED: node_modules/@supabase/server/docs/ssr-frameworks.md:7-20] |
| `@supabase/supabase-js` | 2.119.0 | Auth, MFA, and typed database client surface. | Installed Auth/data client; its experimental admin MFA factor API is a factor-reset candidate with a documented post-delete logout side effect, not proof of D-09's pre-reset revocation order. [VERIFIED: package.json:9-21] [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] |
| Supabase Postgres/RLS + SQL migrations | hosted | One-profile integrity, access policy, application decisions, audit history. | Approved managed system of record with hosted isolated testing. [VERIFIED: docs/DATA_MODEL.md:182-200] [VERIFIED: docs/TECH_STACK.md:94-103] |

### Supporting

| Library | Version | Purpose | When to Use |
|---|---:|---|---|
| Zod | project-approved, not installed | Parse `FormData`, callback parameters, and mutable user inputs. | Required new runtime-validation dependency at every public/server-action trust boundary; registry provenance/pin remains a checkpoint. [VERIFIED: docs/TECH_STACK.md:17-54] |
| Vitest | not installed | Unit and hosted-integration projects. | Add only in the approved test-setup task, behind the legitimacy checkpoint below. [VERIFIED: docs/standards/TESTING.md:21-37] |
| `@playwright/test` + `@axe-core/playwright` | not installed | Role journeys, browser-visible state, automated a11y. | Add in the same approved test-setup task; manual keyboard/screen-reader checks remain required. [VERIFIED: docs/standards/TESTING.md:21-37] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|---|---|---|
| Shared SSR/server access context | Rely on `proxy.ts` route gating | Rejected: the installed proxy only refreshes claims, and proxy/UI visibility cannot perform current application role, ownership, MFA, or live-session authorisation. [VERIFIED: src/proxy.ts:1-35] [VERIFIED: docs/SYSTEM_DESIGN.md:39-47] |
| Atomic `auth.users` registration trigger | Auth signup followed by a browser/database write | Rejected: a follow-up can fail or be replayed after Auth identity creation. A trigger executes with the signup insert, but must be tested because trigger failure blocks signup. [CITED: https://supabase.com/docs/guides/auth/managing-user-data] |
| D-09 pre-reset session revocation | `auth.admin.signOut(userId)` or factor delete as an atomic replacement | Unresolved: installed `signOut` requires a `"valid, logged-in JWT"`, and the documented factor delete's session effect happens as part of/after deletion. Neither establishes revoke-and-confirm-before-reset. [VERIFIED: node_modules/@supabase/auth-js/src/GoTrueAdminApi.ts:132-163] [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] |

**Installation:** Core identity/access packages are installed; Zod is not. The only required new dependencies are `zod`, `vitest`, `@playwright/test`, and `@axe-core/playwright`. They must receive exact pins only after the human verification checkpoint below, not an unpinned command. `jsdom`, React Testing Library, `@vitejs/plugin-react`, and `vite-tsconfig-paths` are optional only if a concrete later test requires them. [VERIFIED: package.json:9-21] [VERIFIED: docs/standards/TESTING.md:21-37]

## Package Legitimacy Audit

The legitimacy seam returned `SUS` with every registry signal unavailable, and `npm view` did not return in this environment even after a read-only retry. This is a tooling-observation, not evidence that an official package is malicious. Package names below are sourced from installed Next 16 testing guides or installed project dependencies, but the planner must schedule `checkpoint:human-verify` before each new test dependency is installed.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---|---|---|---|---|---|---|
| `zod` | npm | unavailable | unavailable | unavailable | Unverified | Required runtime validation package; project-approved but its registry provenance and exact pin were not verified in this session. [VERIFIED: docs/TECH_STACK.md:17-54] |
| `vitest`, `@playwright/test`, `@axe-core/playwright` | npm | unavailable | unavailable | unavailable | SUS | Required test packages; registry metadata/pinning remains unavailable and requires a human checkpoint. [VERIFIED: docs/standards/TESTING.md:21-37] |

**Packages removed due to [SLOP] verdict:** none.

**Packages flagged as suspicious [SUS]:** `vitest`, `@playwright/test`, and `@axe-core/playwright`, due to unavailable registry metadata. `zod` is unverified for the same installation checkpoint. Optional browser-component packages are not Wave 0 requirements.

## Architecture Patterns

### System Architecture Diagram

```mermaid
flowchart LR
  B[Browser form or link] --> A[Next Server Action / Route Handler]
  P[Next proxy] --> C[@supabase/ssr cookie refresh]
  C --> A
  A --> V[verifyCredentials + verified claims]
  V --> G[Shared requireAccess rule]
  G --> L{Live session + current access + ownership + MFA?}
  L -- no --> E[Safe denial / sign-in / restricted flow]
  L -- yes --> R[RLS-scoped operation]
  R --> DB[(Postgres: profile, access, application)]
  R --> AU[(auth.sessions)]
  R --> AD[(private audit_events)]
  T[Trusted owner, in person] --> REC[Record recovery intent]
  REC --> GATE{D-09: all sessions revoked and confirmed before reset?}
  GATE -- no --> HOLD[Keep factor reset unavailable]
  GATE -- yes --> MFA[Later: admin factor-reset candidate]
  MFA --> AU
  MFA --> AD
  SMTP[Supabase Auth + Resend SMTP] --> B
```

### Recommended Project Structure

```text
src/
├── app/(account)/                 # account pages; forms call Server Actions
├── app/(admin)/                   # UI only; no authority embedded in routes
├── app/actions/                   # thin validated action entry points
├── lib/access/                    # server-only requireAccess + safe DTOs
├── lib/accounts/                  # registration, application decision, profile rules
├── lib/supabase/                  # browser, SSR, and verified server contexts
└── lib/validation/                # Zod schemas for public/callback inputs
supabase/
├── migrations/                    # ordered SQL, RLS, functions, trigger
└── tests/                         # database policy tests if CLI availability is approved
tests/
├── integration/                   # eCSkwela-test only
├── e2e/                           # Playwright role journeys
└── fixtures/                      # per-run fixture builders; never committed secrets
```

### Pattern 1: Verified server context, then current access

**What:** Let SSR read and rotate cookies, verify the fresh token with `verifyCredentials`, then perform one server-only current-access/live-session rule before creating the operation's safe DTO or mutation. `getClaims()` in the proxy supports refresh; it is not an authorisation decision. [VERIFIED: src/proxy.ts:25-35] [VERIFIED: node_modules/@supabase/server/docs/ssr-frameworks.md:7-20]

**When to use:** Every protected Server Component, Server Action, Route Handler, and later private file request. Do not store this decision across requests. [VERIFIED: docs/SYSTEM_DESIGN.md:39-47]

**Implementation contract:**

1. Require an authenticated verified token and derive actor identity only from its claims.
2. In a narrow server-only lookup, prove the `session_id` belongs to the actor and is still present in `auth.sessions`; read current `private.account_access`; enforce required role, active/approved conditions, ownership, and admin `aal2`.
3. For direct Data API access, use restrictive RLS that repeats owner/role/MFA/live-session predicates. A security-definer predicate must pin `search_path`, qualify all relations, reveal only a boolean, revoke default execute, and receive only the minimum role grant. [CITED: https://supabase.com/docs/guides/database/functions] [CITED: https://supabase.com/docs/guides/database/postgres/row-level-security]

### Pattern 2: Auth-signup trigger owns initial records

**What:** Validate name/email/password/requested role at the Server Action, pass only non-authorising registration metadata to `auth.signUp`, then an `AFTER INSERT ON auth.users` security-definer trigger inserts the profile, pending access, and requested student/professor application in the same transaction. The trigger rejects anything outside the two public requested roles. [CITED: https://supabase.com/docs/guides/auth/managing-user-data]

**When to use:** Public registration only. Trusted administrator provisioning uses a separate server-only transactional function and audit event; it never shares the public role path. [VERIFIED: docs/SYSTEM_DESIGN.md:19-25]

**Critical rule:** User metadata may transport the initial requested role but must never be used for later authorisation. Supabase says `raw_user_meta_data` is user-editable and unsafe for security-sensitive authorisation/RLS. [CITED: https://supabase.com/docs/guides/database/postgres/row-level-security]

### Pattern 3: Decision/provisioning transaction with durable audit

**What:** One narrow database operation locks the pending application, rechecks current administrator access/MFA, applies exactly one approve/reject result, updates protected current access only on approval, and appends its audit event before committing. A second request sees the existing immutable decision and returns the D-32 result without overwriting it. [VERIFIED: docs/SYSTEM_DESIGN.md:101-115] [VERIFIED: docs/DATA_MODEL.md:192-200]

**When to use:** Application approval/rejection, trusted administrator provisioning, recovery audit marking, and any later role transition.

### Pattern 4: Owner-approved lost-authenticator recovery is blocked pending a D-09 spike

**What:** Require the project owner's completed in-person ID/account-email check outside the browser, with no retained ID copy, and write a protected recovery-intent audit record. Then stop: the reset path may not call `deleteFactor` until an OI-004 spike establishes a supported server-only method to revoke **all** target sessions and independently confirm each is no longer live **before** any factor reset. The installed `deleteFactor({ userId, id })` signature is relevant only as a later factor-reset candidate; its documented post-delete logout side effect cannot prove the required ordering. [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] [VERIFIED: docs/SYSTEM_DESIGN.md:29-37]

**When to use:** D-07 through D-09 only. It is not a public factor-reset endpoint. Until the spike passes, show the agreed recovery explanation but keep reset unavailable and do not report completion.

**Required go/no-go proof:** In `eCSkwela-test`, create two target sessions and a verified TOTP factor; use the candidate pre-reset revocation mechanism; prove both pre-issued tokens' `session_id`s fail the live-session predicate **before** a factor call is attempted; then, and only then, perform the documented factor reset candidate and prove fresh password sign-in plus fresh TOTP verification is required for admin functions. If a supported pre-reset mechanism or confirmation cannot be demonstrated, reject the reset operation and retain the OI-004 gap. Hosted two-session checks only after delete are insufficient. [VERIFIED: docs/standards/TESTING.md:49-68]

### Anti-Patterns to Avoid

- **Treating `proxy.ts` as access control:** It currently invokes `getClaims()` for refresh and does not inspect role/status/ownership/live session. Put real checks at each data/action/file entry point. [VERIFIED: src/proxy.ts:25-35]
- **Trusting mutable metadata or a role stored in a client form:** Keep authorisation in `private.account_access`; reject public administrator roles. [VERIFIED: docs/DATA_MODEL.md:192-200] [CITED: https://supabase.com/docs/guides/database/postgres/row-level-security]
- **Using only JWT signature/expiration for revocation:** A revoked access JWT can still be cryptographically valid until expiration; match `session_id` to `auth.sessions` for this project’s next-operation guarantee. [CITED: https://supabase.com/docs/guides/auth/sessions]
- **Clearing the browser before remote current-device revoke is confirmed:** return D-29's retry state rather than a success claim; only clear cookies after server-side revoke success. [VERIFIED: docs/SYSTEM_DESIGN.md:41-43]
- **Starting factor deletion before all sessions are revoked and confirmed:** normal unenrollment requires AAL2; the installed admin delete capability has a documented logout side effect but does not establish D-09 ordering. Keep lost-authenticator reset unavailable until the OI-004 pre-reset proof passes. [CITED: https://supabase.com/docs/reference/javascript/auth-mfa-unenroll] [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204]

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Password hashing/recovery links | Application password table or reset tokens | Supabase Auth sign-up/recovery/update flows | Auth owns credentials and recovery authorisations; project records/logs must not copy them. [VERIFIED: docs/SYSTEM_DESIGN.md:19-27] |
| Cookie refresh/session rotation | Custom JWT cookie parser/refresher | `@supabase/ssr` proxy + server client | SSR package handles the cookie lifecycle; stale cookie verification otherwise fails. [VERIFIED: node_modules/@supabase/server/docs/ssr-frameworks.md:7-20] |
| JWT cryptography | Home-grown decoding/signature checks | `verifyCredentials` from `@supabase/server/core` | It verifies against JWKS before a context client is created. [VERIFIED: node_modules/@supabase/server/docs/core-primitives.md:1-130] |
| MFA secrets/QR/TOTP verification | Database TOTP secret or custom generator | Supabase Auth MFA enroll/challenge/verify | Factors and their secrets stay Auth-managed. [VERIFIED: docs/SYSTEM_DESIGN.md:29-37] |
| Lost-authenticator recovery | Direct mutation of `auth.sessions`, invented admin sign-out-by-user API, or delete-first reset | OI-004 go/no-go spike for a documented pre-reset revoke-and-confirm method; only then consider installed `deleteFactor({ userId, id })` | The installed SDK documents logout as a factor-delete side effect, not confirmed revocation before reset. Never use unsupported Auth-schema mutation to fill this gap. [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] [VERIFIED: node_modules/@supabase/auth-js/src/GoTrueAdminApi.ts:132-163] |
| Role/status history | Profile flags or user metadata | Separate protected access/application records plus append-only audit | The data model requires separate requested/application/current-access state and protected audit history. [VERIFIED: docs/DATA_MODEL.md:28-38] [VERIFIED: docs/DATA_MODEL.md:175-200] |

**Key insight:** Browser navigation and a valid JWT are transport conveniences; neither is the current authorisation source of truth. The record-level and server-level checks must agree at every operation.

## Common Pitfalls

### Pitfall 1: Browser-visible admin state becomes authority

**What goes wrong:** A user changes profile/user metadata or posts directly to a Server Action and gains role-like behaviour.

**How to avoid:** Derive identity from verified claims, read protected current access, do not use `raw_user_meta_data` for policy, and keep Server Action input to the requested data rather than a role/access object. [CITED: https://supabase.com/docs/guides/database/postgres/row-level-security] [VERIFIED: node_modules/next/dist/docs/01-app/02-guides/server-actions.md:200-290]

### Pitfall 2: Revoked token survives until `exp`

**What goes wrong:** A direct data client keeps using an access token after current-device sign-out or a role/status decision.

**How to avoid:** Live-session predicate on direct database paths and `requireAccess` checks in every backend entry point; test with a previously issued token after revocation. [CITED: https://supabase.com/docs/guides/auth/sessions]

### Pitfall 3: Stale role/AAL decision cached across operations

**What goes wrong:** A pending/restricted user reaches a protected action after an earlier page render, or a password-only admin reaches an admin mutation.

**How to avoid:** No persistent authorization cache; make `aal2`, current access, and live session inputs to every admin decision. [VERIFIED: docs/SYSTEM_DESIGN.md:31-47]

### Pitfall 4: Registration succeeds in Auth but has no usable application record

**What goes wrong:** A follow-up write fails or a repeat creates another application/profile.

**How to avoid:** Auth-user insert trigger creates the required records transactionally; unique profile identity and a constrained public requested-role input; test invalid trigger behavior because it can block signup. [CITED: https://supabase.com/docs/guides/auth/managing-user-data]

### Pitfall 5: Recovery violates the required revocation-before-reset order

**What goes wrong:** A reset calls `deleteFactor` first and uses its documented logout side effect or later session checks to claim D-09 compliance.

**How to avoid:** Treat the no-target-JWT pre-reset revocation operation and its independent confirmation as an OI-004 spike gate. Prove every target session absent before any factor call; otherwise leave reset unavailable. A factor delete's documented logout side effect remains a later candidate fact, not an ordering proof. [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204]

### Pitfall 6: Email delivery is mistaken for configured acceptance

**What goes wrong:** Confirmation/recovery UI is marked complete although no controlled sender domain or SMTP delivery exists.

**How to avoid:** Build non-delivery-dependent work now, but gate live confirmation/recovery tests on OI-003. Default Supabase SMTP sends only to authorised team addresses; custom SMTP settings and current plan limits require real setup evidence. [CITED: https://supabase.com/docs/guides/auth/auth-smtp]

## Code Examples

### Compose cookie management and verified server context

```ts
// Source: node_modules/@supabase/server/docs/ssr-frameworks.md
const { data: { session } } = await ssrClient.auth.getSession();

const { data: auth, error } = await verifyCredentials(
  { token: session?.access_token ?? null, apikey: null },
  { auth: "user", env },
);

if (error || !auth?.jwtClaims) {
  return { kind: "authentication-required" };
}

const supabase = createContextClient({
  auth: { token: auth.token },
  env,
});
```

The next line belongs in a shared `requireAccess` rule: read current protected access and prove the verified token’s `session_id` is still live before using `supabase`. This extends the installed example to the project’s locked current-session policy. [VERIFIED: node_modules/@supabase/server/docs/ssr-frameworks.md:113-190] [VERIFIED: docs/SYSTEM_DESIGN.md:39-47]

### Server Action entry contract

```ts
// [ASSUMED] Project skeleton: route/name/error discriminants are proposals,
// not existing source values. Preserve this server-boundary shape.
"use server";

export async function saveProfile(formData: FormData) {
  const input = profileSchema.safeParse({ fullName: formData.get("fullName") });
  if (!input.success) return { kind: "validation", fieldErrors: input.error.flatten().fieldErrors };

  const access = await requireAccess({ operation: "profile.update" });
  if (!access.ok) return access.result;

  return updateOwnProfile(access.actorId, input.data);
}
```

This is a skeleton, not a complete implementation. Its non-negotiable elements—server-side auth/authorisation, untrusted `FormData` validation, and constrained serializable returns—are the Next 16 contract. [VERIFIED: node_modules/next/dist/docs/01-app/02-guides/server-actions.md:200-290]

### Trusted owner recovery API fact (not a runnable sequence)

The installed experimental SDK exposes `supabase.auth.admin.mfa.deleteFactor({ userId, id })`; its type contract says: `"Deletes a factor on a user. This will log the user out of all active sessions if the deleted factor was verified."` [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] Do not turn this signature into a runnable Phase 1 recovery sequence yet: it does not establish the required revoke-and-confirm-before-reset step. The compliant pre-reset mechanism remains an explicit OI-004 go/no-go gap.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|---|---|---|---|
| `getSession()`/proxy route gating as the final access check | SSR cookie lifecycle plus verified credential, current access, live-session, ownership, and applicable AAL checks at each operation | Current project/system design | Existing `src/proxy.ts` is retained for refresh only; application access must be added separately. [VERIFIED: src/proxy.ts:1-35] [VERIFIED: docs/SYSTEM_DESIGN.md:39-47] |
| Local Supabase/Docker testing | Isolated hosted `eCSkwela-test` target with per-run fixtures | ADR-010 | Do not add a local stack to solve Phase 1 tests. [VERIFIED: docs/adr/ADR-010-hosted-isolated-test-project.md:11-21] |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|---|---|---|
| A1 | [ASSUMED] A small server-only `private.is_live_session()` security-definer boolean can be composed into all Phase 1 RLS policies without unacceptable target-performance impact. Official docs support the security-definer discipline and session lookup, but not this exact schema/function design. | Architecture Patterns | Direct Data API may need a different audited policy/function structure. |
| A2 | [ASSUMED] A supported target-user all-session revocation API/operation can be established without the locked-out user's JWT and independently confirmed before a factor reset. | Recovery Pattern / OI-004 spike | Without it, D-09 cannot be implemented or accepted; reset must remain unavailable. |
| A3 | [ASSUMED] The planner can use a single verified TOTP factor as the recovery reset target once the pre-reset gate exists; accounts with multiple verified factors need an explicit owner policy before deletion selection. | Recovery Pattern | Could delete an unintended factor or leave an account’s MFA state ambiguous. |

<a id="open-questions"></a>
## Planning Dispositions

The following dispositions close execution sequencing without claiming missing provider mechanisms, owner inputs, package pins, or acceptance evidence. Their factual evidence gates remain open under `OPEN_ITEMS.md` until the named plan executes.

1. **D-09 all-session revocation before factor reset — planning disposition RESOLVED; mechanism evidence OPEN under OI-004.**
   - Verified facts: installed `auth.admin.signOut` requires a `"valid, logged-in JWT"`; installed `deleteFactor({ userId, id })` documents logout only as a verified-factor delete side effect. No inspected source proves the required trusted-owner revoke-all-and-confirm-absence operation before reset. [VERIFIED: node_modules/@supabase/auth-js/src/GoTrueAdminApi.ts:132-163] [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204]
   - Execution disposition: Plan 11 begins with a bounded supported-API GO/NO-GO spike. It records NO-GO and keeps reset unavailable unless it proves all target sessions absent before any factor call. Direct Auth-table mutation, delete-first evidence, and simulated ordering remain forbidden. Missing API proof is not labelled resolved.

2. **Multiple verified recovery factors — planning disposition RESOLVED; owner scope decision remains an execution checkpoint.**
   - Verified facts: installed admin factor list/delete supports target `userId`; any delete remains downstream of the D-09 proof. D-07–09 do not choose one lost verified factor versus all verified TOTP factors. [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204]
   - Execution disposition: Plan 11 Task 2 blocks mutation until the owner selects NO-GO, one explicitly identified verified TOTP factor, or all verified TOTP factors. Ambiguous multi-factor recovery is refused; the plan does not invent a default scope.

3. **Email sender domain and live delivery — planning disposition RESOLVED; owner input and live acceptance remain OPEN under OI-003.**
   - Verified facts: Resend custom SMTP and no additional spend are selected; no DNS-controlled no-cost domain, SMTP configuration, current-limit evidence, or successful delivery exists.
   - Execution disposition: Plan 09 alone is gated by the owner-provided no-cost domain/DNS/SMTP/mailbox inputs and real received-message evidence. Plans 10, 11, 12, and other independent implementation do not depend on Plan 09. Full Phase 01 completion still requires Plan 09; fixture confirmation is never delivery evidence. Missing domain and live delivery are not labelled resolved.

4. **Test-tool versions and installation legitimacy — planning disposition RESOLVED; exact pins remain a pre-install human gate.**
   - Verified facts: the project approves Vitest, Playwright, and axe and defines their commands after setup; registry metadata and compatible exact pins were unavailable in this research session. [VERIFIED: docs/standards/TESTING.md:21-37]
   - Execution disposition: Plan 01 Task 1 verifies official provenance, integrity, exact compatible versions, the approved Supabase CLI distribution, and Chromium-only assets before any install or lockfile change. Absent or rejected evidence stops setup; no version is inferred here.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js | Next app/test tooling | ✓ | 24.22.1 | — |
| npm | dependency/static commands | ✓ | 11.19.1 | — |
| Installed Next/Supabase libraries | core Phase 1 contexts | ✓ | Next 16.4.6; Supabase package versions in Standard Stack | — |
| Zod | runtime validation at public boundaries | ✗ | — | Required new dependency after registry/pinning checkpoint. |
| Supabase CLI | migrations/type generation/hosted DB tests | ✗ | — | Install only in an authorised setup task; never switch to local Docker. |
| Vitest/Playwright/axe CLI + browser assets | behavioral/browser validation | ✗ | — | Add only after package legitimacy checkpoint; component-test extras remain optional. |
| Hosted `eCSkwela-test` access/config | integration/recovery validation | unverified this session | historical target reference only | Do not run hosted tests until target guard and credentials are authorised. |
| Resend SMTP + verified sender domain | email delivery acceptance | ✗ | — | OI-003 remains a human/service gate; no paid fallback. |

**Missing dependencies with no fallback:** live confirmation/recovery email acceptance requires OI-003; factor reset requires a supported pre-reset all-session revocation and confirmation proof under OI-004.

**Missing dependencies with fallback:** Supabase CLI/test runners can be installed only through the later approved setup task; implementation planning can proceed without running them.

## Validation Architecture

### Test Framework

| Property | Value |
|---|---|
| Framework | Vitest unit + hosted integration projects; Playwright with axe for role journeys; all approved but unconfigured. [VERIFIED: docs/standards/TESTING.md:19-37] |
| Config file | none — Wave 0 must add it after the package checkpoint. |
| Quick run command | `npm exec --no -- vitest run --project unit` |
| Full suite command | `npm run lint && npm exec --no -- next typegen && npm exec --no -- tsc --noEmit && npm run build && npm exec --no -- vitest run --project unit && npm exec --no -- vitest run --project integration && npm exec --no -- playwright test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| FR-AUTH-01 | Valid pending registration; invalid/public-admin submission creates no privileged access; trigger repeat safety. | hosted integration | `npm exec --no -- vitest run --project integration` | ❌ Wave 0 |
| FR-AUTH-02 | AAL2 admin decision is atomic; owner-only status; repeated/conflicting decision preserves first decision/audit. | hosted integration + e2e | `npm exec --no -- vitest run --project integration`; `npm exec --no -- playwright test` | ❌ Wave 0 |
| FR-AUTH-03 | Trusted provisioning only; profile edit cannot change authority; audit is immutable to ordinary client. | integration | `npm exec --no -- vitest run --project integration` | ❌ Wave 0 |
| FR-AUTH-04 | Invalid/pending/rejected/suspended/revoked-session callers are denied next protected operation; verified approved roles pass. | integration + e2e | `npm exec --no -- vitest run --project integration`; `npm exec --no -- playwright test` | ❌ Wave 0 |
| FR-AUTH-05 | Valid/invalid/expired recovery authorisation; live email delivery only after OI-003; lost-authenticator reset unavailable unless OI-004 proves pre-reset all-session revocation. | unit + hosted integration + manual service gate | `npm exec --no -- vitest run --project unit`; `npm exec --no -- vitest run --project integration` | ❌ Wave 0 |
| FR-AUTH-06 | Current session revoke succeeds before success UI; a pre-issued token fails backend and direct RLS operation. | hosted integration + e2e | `npm exec --no -- vitest run --project integration`; `npm exec --no -- playwright test` | ❌ Wave 0 |
| FR-ROLE-04 | Own full-name change persists while role/status/approval remain unchanged; other owner denied. | unit + hosted integration + e2e | `npm exec --no -- vitest run --project unit`; `npm exec --no -- vitest run --project integration`; `npm exec --no -- playwright test` | ❌ Wave 0 |
| OI-004 / D-09 gate | Every target fixture session is revoked and independently absent before any factor-reset call; otherwise reset remains unavailable. | hosted integration go/no-go spike | `npm exec --no -- vitest run --project integration` | ❌ Wave 0 |
| NFR-SEC-01/02/05, NFR-UX-01 | Live-session/RLS/MFA/audit resistance and accessible account workflow. | hosted integration + e2e + axe/manual | `npm exec --no -- vitest run --project integration`; `npm exec --no -- playwright test` | ❌ Wave 0 |

### Tracer First: prove a real guarded user workflow

The baseline tracer is a thin, production-quality vertical workflow—not a logging subsystem. After minimal fixture/target-guard setup, an ordinary approved fixture user must sign in, load only their profile through a fresh verified credential/current-access/live-session/RLS path, explicitly save a full-name change to real guarded `eCSkwela-test` Postgres, then reopen/reload and prove the saved value persists. The same baseline must prove an unauthorised caller and a pre-issued, revoked-session caller are denied. This is the first expansion gate; broader registration, approval, MFA, and email work follows only after it passes. [VERIFIED: docs/SYSTEM_DESIGN.md:39-47] [VERIFIED: docs/standards/TESTING.md:49-68]

Use a request reference only where needed to relate the safe response to mandated protected administrative audit; retain the owning data model's append-only audit and never log passwords, recovery tokens, TOTP secrets, raw JWTs, SMTP credentials, or unneeded personal content. Do not introduce actor/session correlation logging as a new product requirement. [VERIFIED: docs/SYSTEM_DESIGN.md:71-84] [VERIFIED: docs/DATA_MODEL.md:175-186]

### Sampling Rate

- **Per task commit:** applicable unit project plus `npm run lint`, `npm exec --no -- next typegen`, and `npm exec --no -- tsc --noEmit`.
- **Per wave merge:** full static suite and available integration suite against guarded `eCSkwela-test`.
- **Phase gate:** vertical approved-user workflow green plus full applicable suite; explicit record of skipped SMTP delivery, unavailable D-09 reset, owner in-person recovery check, or hosted configuration gates. Do not convert skipped gates into a pass.

### Wave 0 Gaps

- [ ] `vitest.config.mts` with distinct `unit` and `integration` projects; Node default and DOM only where a component requires it.
- [ ] `playwright.config.ts` configured to a built application and a guarded test-only base URL.
- [ ] `tests/fixtures/phase1.ts` with run-scoped identities, role/access builders, cleanup limited to that run, and no committed credentials.
- [ ] `tests/integration/access-boundary.test.ts` for live session, status, role, owner, admin AAL2, RLS, audit immutability, and concurrent decisions.
- [ ] `tests/integration/mfa-recovery.test.ts` for the OI-004 go/no-go spike: prove supported all-session target revocation and absence **before** any factor reset; no delete-first acceptance test.
- [ ] `tests/e2e/account-access.spec.ts` for applicant/status/settings/sign-out/expired/restricted journeys plus axe scans and keyboard assertions.
- [ ] Target guard that refuses test/cleanup unless the configured project reference is exactly `hoshihrcjuklyyhacktd`. [VERIFIED: docs/TECH_STACK.md:94-103]
- [ ] Human/service-gate records: owner’s in-person recovery verification (no retained ID copy), OI-004 pre-reset revocation proof, and OI-003 SMTP delivery evidence.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | yes | Supabase Auth credentials/recovery, server-side verified credentials, current live-session check. |
| V3 Session Management | yes | SSR rotation, server-confirmed local sign-out, `session_id`/`auth.sessions` predicate, no cached access decision. |
| V4 Access Control | yes | Separate private access state, server `requireAccess`, RLS/grants, owner checks, admin AAL2. |
| V5 Input Validation | yes | Zod at Server Actions/callbacks plus transactional business validation. |
| V6 Cryptography | yes | Supabase Auth/JWKS/TOTP; no custom password, JWT, or TOTP crypto. |
| V8 Data Protection | yes | Secret/admin client server-only, minimal DTOs, and protected audit/access tables. |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| Direct POST to an otherwise hidden Server Action | Elevation of privilege | Verify credential/current access/ownership/AAL inside every action; validate `FormData`. [VERIFIED: node_modules/next/dist/docs/01-app/02-guides/server-actions.md:200-290] |
| Stale JWT after sign-out/suspension | Elevation of privilege | Check JWT `session_id` against live Auth session at server and direct database boundary. [CITED: https://supabase.com/docs/guides/auth/sessions] |
| Mutable metadata grants a role | Elevation of privilege | Never use user metadata as authorization; protected access records only. [CITED: https://supabase.com/docs/guides/database/postgres/row-level-security] |
| RLS bypass through broad function/grant | Information disclosure | Private schema, minimal security-definer boolean, pinned `search_path`, explicit execute grants, RLS tests. [CITED: https://supabase.com/docs/guides/database/functions] |
| Lost-authenticator reset before session revocation | Elevation of privilege | OI-004 go/no-go proof of supported all-session revocation and independent absence confirmation before any factor reset; otherwise reset stays unavailable. [VERIFIED: docs/SYSTEM_DESIGN.md:29-37] [VERIFIED: node_modules/@supabase/auth-js/src/lib/types.ts:2175-2204] |
| Sensitive values in logs/audit | Information disclosure | Protected administrative audit only, with no password/token/TOTP secret/ID copy; do not add unneeded correlation logging. [VERIFIED: docs/SYSTEM_DESIGN.md:25-37] |

## Sources

### Primary (HIGH confidence)

- [Installed Next 16 authentication, data-security, Server Action, route, proxy, Vitest, and Playwright guides](../../../node_modules/next/dist/docs/01-app/) — App Router composition, direct-POST action security, cache/redirect behavior, and test boundaries.
- [Installed `@supabase/server` SSR and core primitive guides](../../../node_modules/@supabase/server/docs/ssr-frameworks.md) — exact SSR/server composition.
- [Installed `@supabase/auth-js` admin MFA types](../../../node_modules/@supabase/auth-js/src/lib/types.ts) — verified-factor `deleteFactor` active-session logout contract.
- [Project source of truth](../../../docs/SYSTEM_DESIGN.md) — required protected operation, recovery, and live-session behavior.
- [Project source of truth](../../../docs/DATA_MODEL.md) — separate profile/application/access/audit ownership.

### Secondary (MEDIUM confidence)

- [Supabase Auth sessions](https://supabase.com/docs/guides/auth/sessions) — `session_id` relationship to `auth.sessions` and revoked JWT window.
- [Supabase user management](https://supabase.com/docs/guides/auth/managing-user-data) — Auth-user trigger pattern and transaction caveat.
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [database functions](https://supabase.com/docs/guides/database/functions) — RLS/security-definer constraints.
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) — default sender restrictions and custom SMTP gate.

### Tertiary (LOW confidence)

- npm registry metadata: unavailable in this research environment; package-install decisions are intentionally checkpointed rather than inferred.

## Metadata

**Confidence breakdown:**

- Standard stack: HIGH — installed package versions and local framework docs were read.
- Architecture: HIGH — matches locked project sources and installed SSR/server composition guidance.
- Recovery API behavior: MEDIUM — installed SDK explicitly documents it but marks it experimental; hosted proof remains mandatory.
- Pitfalls: HIGH — based on installed framework docs and official Supabase docs.

**Research date:** 2026-11-18
**Valid until:** 2026-11-25 for Supabase API/package and SMTP observations; recheck before installing or configuring services.
