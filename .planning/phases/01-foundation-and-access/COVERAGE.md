# Phase 01 Supabase Capability Coverage

Status: planned, not implementation evidence. The default is **INTEGRATE** for every Supabase capability needed by Phase 01. An **OPT-OUT** row is permitted only where the capability is unused by the locked phase scope and the reason is explicit.

All hosted integration, E2E, fixture, migration, and verification activity is guarded to project ref `hoshihrcjuklyyhacktd`. Ordinary public/authenticated clients make behavior assertions; service-role authority is restricted to run-scoped setup/cleanup, owner-controlled server-only trusted administrator provisioning with protected audit, and explicitly owner-operated recovery after its proof/checkpoint gates. None is an ordinary product-client bypass.

## Canonical coverage matrix

| capability | decision | reason |
|---|---|---|
| email/password signup | INTEGRATE | |
| email confirmation token exchange | INTEGRATE | |
| confirmation resend | INTEGRATE | |
| email/password sign-in | INTEGRATE | |
| password reset email request | INTEGRATE | |
| recovery password update | INTEGRATE | |
| signed-in password update | INTEGRATE | |
| SSR session cookie read/write/refresh | INTEGRATE | |
| credential/claims verification | INTEGRATE | |
| live session membership | INTEGRATE | |
| current-device and all-session sign-out APIs | INTEGRATE | All-session owner recovery remains blocked until supported ordering proof and human scope approval pass. |
| MFA TOTP enroll | INTEGRATE | |
| MFA challenge/verify | INTEGRATE | |
| MFA factor list | INTEGRATE | |
| MFA factor delete | INTEGRATE | Owner-only use remains blocked until revoke-before-delete proof and explicit factor-scope approval. |
| admin fixture user management | INTEGRATE | |
| trusted administrator assignment | INTEGRATE | Owner-operated server-only assignment of an existing verified identity, guarded by explicit target/identity/confirmation inputs and an atomic protected audit record. |
| owner recovery admin APIs | INTEGRATE | Privileged, non-public, in-person-verified, proof-gated use only. |
| custom SMTP | INTEGRATE | Completion requires owner-controlled no-cost domain/DNS and real delivery evidence. |
| social OAuth providers | OPT-OUT | Phase 01 locks identity to email/password and defines no social-provider surface. |
| magic-link or OTP sign-in | OPT-OUT | Confirmation/recovery links are not approved passwordless sign-in methods. |
| phone or SMS auth | OPT-OUT | No phone identity, SMS provider, field, or user story is approved. |
| anonymous auth | OPT-OUT | Named email/password identity and linked provisioning are required. |
| enterprise SSO or SAML | OPT-OUT | No institution IdP or SSO requirement exists in Phase 01. |
| CAPTCHA provider | OPT-OUT | No provider/configuration is selected; adding one would expand external-service scope. |
| additional Auth webhooks or hooks | OPT-OUT | Provisioning and authorization are already owned by database/server boundaries. |
| Postgres migrations | INTEGRATE | |
| Data API reads | INTEGRATE | |
| Data API writes | INTEGRATE | |
| Row Level Security | INTEGRATE | |
| explicit table and function grants | INTEGRATE | |
| private schema | INTEGRATE | |
| security-definer functions | INTEGRATE | |
| database triggers | INTEGRATE | |
| RPC and transactions | INTEGRATE | |
| generated TypeScript database types | INTEGRATE | |
| Realtime | OPT-OUT | D-30 requires explicit Refresh and no realtime subscription behavior is approved. |
| Storage | OPT-OUT | No file upload is approved and D-08 forbids retaining university ID copies. |
| Edge Functions | OPT-OUT | Next server boundaries and Postgres RPC cover every approved Phase 01 workflow. |
| Queues or Cron | OPT-OUT | No asynchronous or recurring Phase 01 behavior is approved. |
| database branching or local stack | OPT-OUT | Assignment requires the guarded hosted test project and forbids local Supabase/Docker fallback. |
| direct auth-schema DML | OPT-OUT | Unsupported direct auth-table mutation is explicitly forbidden. |
| CLI migration new | INTEGRATE | |
| CLI project link/status/help inspection | INTEGRATE | |
| CLI migration push | INTEGRATE | Human-reviewed additive push to the guarded test project only. |
| CLI type generation | INTEGRATE | |
| local supabase start or Docker | OPT-OUT | Hosted isolated verification is required and local runtime changes are prohibited. |
| production database reset or seed | OPT-OUT | Destructive/production mutation is forbidden; fixtures belong only to eCSkwela-test. |
| browser Supabase client | INTEGRATE | |
| server Supabase client | INTEGRATE | |
| proxy auth refresh | INTEGRATE | Non-authoritative cookie refresh and optimistic routing only. |
| service-role client | INTEGRATE | Run-scoped fixtures, owner-controlled server-only trusted administrator provisioning with protected audit, and proof-gated owner recovery only; never browser-visible or an ordinary product-client bypass. |

## Auth and session surface

| Supabase capability | Status | Phase use or reasoned opt-out | Plan/evidence owner |
|---|---|---|---|
| Email/password `signUp` | INTEGRATE | Public registration with strict student/professor request enum; provisioning trigger creates linked records. | 01-02, 01-05 |
| Email confirmation token exchange | INTEGRATE | Confirmation activates email identity while application/access remain Pending. | 01-05, 01-09 |
| Confirmation resend | INTEGRATE | Real custom-SMTP delivery with provider/server cooldown. | 01-05, 01-09 |
| Email/password `signInWithPassword` | INTEGRATE | Credentials are followed by current access, live session, role/status, ownership, and MFA checks. | 01-06, 01-15 |
| Password reset email request | INTEGRATE | Non-enumerating request and live custom-SMTP evidence. | 01-08, 01-09 |
| Recovery session/password `updateUser` | INTEGRATE | Valid one-time recovery changes password, then returns to sign-in; it never grants app access. | 01-08 |
| Signed-in password `updateUser` | INTEGRATE | Separate settings section with current live-session authorization. | 01-10 |
| Session cookie read/write/refresh with `@supabase/ssr` | INTEGRATE | Server/client factories and proxy cookie refresh; proxy remains optimistic only. | 01-04, 01-06, 01-10 |
| Credential/claims verification | INTEGRATE | Fresh credential verification is the first server authorization step. | 01-04 |
| Live session membership (`session_id` → `auth.sessions`) | INTEGRATE | Revoked/expired sessions are denied at the next protected operation. | 01-02, 01-04, 01-10 |
| Current-device/global sign-out supported APIs | INTEGRATE | Remote revoke and absence proof precede cookie clearing/success; all-session mechanism is proof-gated for owner recovery. | 01-10, 01-11 |
| MFA TOTP enroll | INTEGRATE | Guided QR/manual-key enrollment with verification. | 01-15 |
| MFA challenge/verify | INTEGRATE | Dedicated admin challenge and aal2 gate. | 01-15 |
| MFA factor list | INTEGRATE | Determines setup/challenge state and owner recovery factor scope. | 01-15, 01-11 |
| MFA factor delete | INTEGRATE, BLOCKED BY PROOF | Owner-only reset may use the supported API only after all sessions are revoked and absence proved; deleteFactor alone is not evidence. | 01-11 |
| Admin user creation/fixture management | INTEGRATE, TEST ONLY | Service-role helper creates labeled fixtures; it is not an application signup path. | 01-01 onward |
| Trusted administrator assignment | INTEGRATE, PRIVILEGED | Owner-only server command validates the configured target and existing verified identity, then calls a service-only idempotent transaction that writes one administrator access record and one protected audit event. Public signup, ordinary clients, browser code, profiles, and metadata cannot invoke it. | 01-02, 01-03, 01-13 |
| Admin user/session/factor management | INTEGRATE, PRIVILEGED | Used only by the bounded owner recovery proof/implementation after in-person verification and explicit factor-scope decision. | 01-11 |
| Auth email hooks/custom SMTP | INTEGRATE | Supabase custom SMTP via Resend free tier and owner-controlled verified domain; live received-message evidence required. | 01-09 |
| Social OAuth providers | OPT-OUT | Locked Phase 01 identity flow is email/password; no social-provider requirement or surface exists. | Out of phase scope |
| Magic-link/OTP sign-in | OPT-OUT | Confirmation/recovery email links do not authorize passwordless sign-in; E03 is email/password. | Out of phase scope |
| Phone/SMS auth | OPT-OUT | No phone identity, SMS provider, data field, or user story is approved. | Out of phase scope |
| Anonymous auth | OPT-OUT | Applicants create named email/password accounts; anonymous identity would conflict with provisioning/ownership invariants. | Out of phase scope |
| Enterprise SSO/SAML | OPT-OUT | No institution IdP or SSO requirement is approved for Phase 01. | Out of phase scope |
| CAPTCHA/third-party bot challenge | OPT-OUT | No provider/configuration is selected; rate limits and server validation are covered without inventing an external service. | Deferred unless separately approved |
| Auth webhooks/hooks beyond SMTP | OPT-OUT | Provisioning and authorization are database/server-owned; no additional external hook is needed. | Out of phase scope |

## Postgres, Data API, and authorization surface

| Supabase capability | Status | Phase use or reasoned opt-out | Plan/evidence owner |
|---|---|---|---|
| Postgres migrations | INTEGRATE | Additive CLI-generated identity/access/RLS/RPC migration with human push gate. | 01-02, 01-03 |
| Public-schema Data API reads | INTEGRATE | Owner profile and safe application/admin view models under RLS/explicit grants. | 01-04, 01-07, 01-10, 01-14 |
| Public-schema Data API writes | INTEGRATE | Full-name-only owner update; application decisions use RPC rather than split client writes. | 01-04, 01-07 |
| Row Level Security | INTEGRATE | Exposed tables require RLS, ownership, current access, live session, and admin aal2 where applicable. | 01-02, 01-03 |
| Explicit table/function grants | INTEGRATE | Least privilege; private schema and security-definer helpers are not broadly executable. | 01-02, 01-03 |
| Private schema | INTEGRATE | Authoritative account access and append-only audit data are not public API records. | 01-02 |
| Security-definer functions | INTEGRATE | Pinned search path, qualified names, revoked PUBLIC, narrow execution grants. | 01-02 |
| Database triggers | INTEGRATE | Confirmed-user provisioning produces one linked profile/access/application set atomically. | 01-02 |
| RPC/transactions | INTEGRATE | Immutable one-winner application decision and trusted administrator assignment update access and audit atomically; recovery audit hook is restricted. | 01-02, 01-07, 01-11, 01-13 |
| Generated TypeScript database types | INTEGRATE | Generated after live migration verification from the same guarded test project. | 01-03 |
| Realtime | OPT-OUT | D-30 requires explicit Refresh, not subscriptions; adding realtime would invent behavior and test complexity. | Out of phase scope |
| Storage | OPT-OUT | No file upload is approved; D-08 explicitly forbids retaining university ID copies. | Out of phase scope |
| Edge Functions | OPT-OUT | Next server actions/route handlers and Postgres RPC own Phase 01 workflows; no edge-function boundary is required. | Out of phase scope |
| Queues/Cron | OPT-OUT | No asynchronous job/recurring Phase 01 behavior is approved. | Out of phase scope |
| Database branching/local stack | OPT-OUT | Assignment requires hosted isolated test project and forbids local Supabase/Docker fallback. | Explicitly prohibited |
| Direct auth-schema DML | OPT-OUT | Unsupported/direct auth-table mutation is forbidden; use supported Auth APIs and read-only session proof only. | Explicitly prohibited |

## CLI, SSR, and operational surface

| Supabase capability | Status | Phase use or reasoned opt-out | Plan/evidence owner |
|---|---|---|---|
| `migration new` | INTEGRATE | Imperative CLI creation preserves the actual generated timestamp path. | 01-02 |
| Project link/status/help inspection | INTEGRATE | Exact installed approved CLI help determines flags; target is proved before mutation. | 01-03 |
| Migration push | INTEGRATE, HUMAN GATE | Only additive reviewed push to `hoshihrcjuklyyhacktd`; no reset/repair. | 01-03 |
| Type generation | INTEGRATE | Runs only after live schema/access tests pass against the same target. | 01-03 |
| Local `supabase start` / Docker | OPT-OUT | The approved verification environment is hosted; local stack is explicitly disallowed for this assignment. | Explicitly prohibited |
| Database reset/seed against production | OPT-OUT | Destructive reset and production mutation are forbidden; fixtures are run-scoped in eCSkwela-test. | Explicitly prohibited |
| Browser `createBrowserClient` | INTEGRATE | Public/session browser interactions only; no service key or authority decision in the browser. | 01-04 onward |
| Server `createServerClient` | INTEGRATE | Cookie-aware server reads/actions with fresh credential/current authorization. | 01-04 onward |
| Proxy auth refresh | INTEGRATE, NON-AUTHORITATIVE | Refreshes/forwards cookies and may make optimistic routing hints; protected operations recheck independently. | 01-04, 01-06, 01-10, 01-14, 01-15 |
| Service-role client | INTEGRATE, CONSTRAINED | Run-scoped test setup/cleanup, trusted administrator assignment, and proof-gated owner recovery only; never shipped to browser or ordinary assertions. | 01-01, 01-11, 01-13 |

## Coverage conclusion

Every Supabase capability used by the locked Phase 01 workflows is assigned to an implementation/evidence plan. Every unused Auth, Data, platform, or local-runtime capability above has a specific scope or safety reason for opt-out. Conditional rows (custom SMTP and owner MFA recovery) remain incomplete until their blocking human/proof checkpoints pass; they are not treated as opt-outs or waived acceptance.
