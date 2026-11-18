---
phase: 01-foundation-and-access
status: draft
nyquist_compliant: true
wave_0_complete: false
last_updated: 2026-11-18
---

# Phase 01 Validation Strategy

This is a plan, not implementation evidence. Phase completion requires the mandatory tracer gate, every automated command below, all live hosted checks against project ref `hoshihrcjuklyyhacktd`, and every blocking human/proof checkpoint. A missing external setup remains a blocker; it is not replaced by a mock, screenshot, provider-acceptance response, or manual assertion.

## Validation invariants

- Test target guard runs before any hosted fixture, migration, integration, browser, or cleanup mutation and fails closed for missing/malformed/non-`hoshihrcjuklyyhacktd` URLs.
- Service-role authority is limited to labeled fixture setup/inspection/cleanup, the owner-controlled server-only trusted administrator provisioning operation with protected audit, and the proof-gated owner recovery operation. Product assertions use ordinary public or signed-in clients; no privileged path is an ordinary product-client bypass.
- The first production behavior gate is `01-04` Task 1: approved sign-in → fresh credential/current access/live session/RLS → own profile read → explicit full-name save → hosted reload persistence → cross-owner/restricted/revoked denial. Plans `01-05` onward do not execute until it passes.
- Schema changes are authored in `01-02`, receive the one-way human checkpoint, then are pushed and live-verified in `01-03` before product verification.
- After the tracer, external gates block only their dependent evidence: Plan 09 owns no-cost SMTP/live delivery and Plan 11 owns the D-09 supported-order proof and recovery decision. Plan 12 executes independently in wave 9 before both wave-10 gates; missing evidence remains incomplete at the final phase gate.
- Trusted administrator assignment is implemented and tested in Plan 13 before Plan 06/15/07 administrator journeys; public registration, ordinary clients, profiles, and metadata never provide an alternate assignment route.
- No test reads or prints repository secret files. Credentials are supplied through the approved runner/hosted dashboard and redacted from logs, traces, screenshots, and summaries.
- Expected failures assert stable result codes/field errors/safe messages/request references. Authorization failures must be observed at the server/data operation, not inferred from hidden UI.
- Run-scoped cleanup proves absence of labeled users, profiles, applications, sessions, factors, and audit fixtures after each hosted suite.

## Wave 0 infrastructure and legitimacy gate

| Gate | Required evidence | Blocking failure |
|---|---|---|
| Package/CLI legitimacy | Human-approved exact pins, official registry/repository identity, integrity metadata, release/maintainer evidence for zod, vitest, @playwright/test, @axe-core/playwright, and selected Supabase CLI; Chromium-only scope | Any [SUS]/unverified item lacks explicit approval; install/lockfile changes are forbidden |
| Runner configuration | `vitest.config.mts` unit/integration separation; `playwright.config.ts` built-app runner; exact scripts in package.json | Runner cannot load, scopes overlap, or extra DOM/UI/icon/animation/font packages appear |
| Hosted target guard | Unit cases for missing, malformed, production/local, wrong-ref, exact-ref, and cross-run cleanup | Any unsafe target or cross-run cleanup is accepted |
| Schema precondition | CLI-created additive migration and complete live specifications exist before push | Fabricated timestamp, destructive reset/repair, missing RLS/grant/race case |

## Per-plan automated gates

| Plan/task | Automated command | Concrete failure signal | Threat refs |
|---|---|---|---|
| 01-01-01 legitimacy checkpoint | `npm view zod name version repository dist.integrity --json && npm view vitest name version repository dist.integrity --json && npm view @playwright/test name version repository dist.integrity --json && npm view @axe-core/playwright name version repository dist.integrity --json` | Registry/provenance/integrity unclear or human pin approval absent | T-01-01, T-01-SC |
| 01-01-02 runners/CLI | `npm run typecheck && npm exec --no -- vitest --version && npm exec --no -- playwright --version && supabase --version` | Type/runner/config/lock/approved-CLI resolution failure or unapproved addition | T-01-01, T-01-SC |
| 01-01-03 target/readiness guard | `npm exec --no -- vitest run --project unit tests/setup/test-target-guard.test.ts && npm exec --no -- vitest run --project integration tests/integration/hosted-readiness.test.ts` | Wrong/missing/local/production target accepted, secret printed, cross-run cleanup allowed, hosted config/connectivity fails, or OI-022/OI-023 isolation/free-plan/no-cost evidence is absent | T-01-02, T-01-03, T-01-47 |
| 01-02-01 schema/access specs | `npm exec --no -- vitest run --project integration tests/integration/foundation-schema.test.ts tests/integration/access-boundaries.test.ts` | Edge/security case absent, privileged assertion used, or pre-migration run does not fail for expected missing behavior | T-01-04 through T-01-07 |
| 01-02-02 migration static gate | `npm run lint && npm run typecheck && npm exec --no -- vitest run --project unit` | Non-CLI/destructive migration, broad grant, metadata trust, unpinned security definer, or static failure | T-01-04 through T-01-07 |
| 01-03-01 push decision | `npm exec --no -- vitest run --project unit tests/setup/test-target-guard.test.ts && npm exec --no -- vitest run --project integration tests/integration/foundation-schema.test.ts tests/integration/access-boundaries.test.ts` | Wrong target, unexpected pre-push result, destructive/ambiguous diff, or no explicit approval | T-01-08, T-01-09 |
| 01-03-02 live schema/type gate | `npm exec --no -- vitest run --project integration tests/integration/foundation-schema.test.ts tests/integration/access-boundaries.test.ts && npm run typecheck` | Live schema/security/race assertion or generated-type check fails | T-01-08 through T-01-10 |
| 01-04-01 mandatory tracer | `npm exec --no -- playwright test tests/e2e/profile-access.spec.ts --project=chromium` | Persistence fails after reload; cross-owner/restricted/revoked operation succeeds; assertion uses privilege; cleanup leaks | T-01-11 through T-01-14 |
| 01-04-02 profile hardening | `npm exec --no -- vitest run --project unit tests/unit/profile-validation.test.ts && npm exec --no -- vitest run --project integration tests/integration/profile-access.test.ts && npm exec --no -- playwright test tests/e2e/profile-access.spec.ts --project=chromium` | Invalid write reaches DB, DTO leaks, denial/UI-only, discard fails, or tracer regresses | T-01-11 through T-01-14 |
| 01-05-01 registration backend | `npm exec --no -- vitest run --project integration tests/integration/registration.test.ts` | Admin input accepted, signup grants access, callback redirects unsafely, cooldown invented, or race/orphan appears | T-01-15 through T-01-18 |
| 01-05-02 registration/confirmation UI and tests | `npm exec --no -- vitest run --project unit tests/unit/registration-validation.test.ts && npm exec --no -- vitest run --project integration tests/integration/registration.test.ts && npm run lint && npm run typecheck` | Admin/malformed input accepted, duplicate/orphan identity records, confirmation grants access, cooldown invented, label/state failure, zero tests, or nonzero exit | T-01-15, T-01-16, T-01-18 |
| 01-06-01 sign-in routing | `npm exec --no -- vitest run --project integration tests/integration/sign-in-mfa.test.ts` | Client/metadata chooses destination, admin below aal2, enumeration, or expired/revoked access | T-01-19, T-01-20 |
| 01-06-02 student/professor/restricted homes | `npm exec --no -- vitest run --project unit tests/unit/auth-validation.test.ts && npm exec --no -- vitest run --project integration tests/integration/sign-in-mfa.test.ts` | Wrong-role/restricted protected operation succeeds, future dashboard appears, expected non-admin branch absent, zero tests, or nonzero exit | T-01-19, T-01-20 |
| 01-06-03 administrator home boundary | `npm exec --no -- vitest run --project integration tests/integration/sign-in-mfa.test.ts` | aal1/wrong-role/stale/revoked/suspended/expired access succeeds, future dashboard appears, zero tests, or nonzero exit | T-01-19, T-01-20 |
| 01-07-01 decision backend | `npm exec --no -- vitest run --project unit tests/unit/application-decision.test.ts && npm exec --no -- vitest run --project integration tests/integration/application-decision.test.ts` | Non-admin/aal1 access, private DTO field, two race winners/audits, non-idempotent retry, or split write | T-01-23 through T-01-26 |
| 01-07-02 admin UI | `npm run lint && npm run typecheck` | Missing empty/error/cardinality state, inaccessible dialog, mutable decided state, clipped action, or stale pending item | T-01-23 through T-01-26 |
| 01-07-03 admin browser/race | `npm exec --no -- vitest run --project integration tests/integration/application-decision.test.ts && npm exec --no -- playwright test tests/e2e/admin-applications.spec.ts --project=chromium` | Unauthorized read/write, divergent race, non-atomic audit/access, keyboard failure, or cleanup leak | T-01-23 through T-01-26 |
| 01-08-01 recovery backend | `npm exec --no -- vitest run --project unit tests/unit/password-validation.test.ts && npm exec --no -- vitest run --project integration tests/integration/password-recovery.test.ts` | Enumeration, client-selected target, invalid update, token leak, or authority change | T-01-27 through T-01-30 |
| 01-08-02 recovery UI | `npm run lint && npm run typecheck` | Enumeration, secret render/storage, invalid form exposure, inaccessible field error, or clipped recovery action | T-01-27 through T-01-30 |
| 01-08-03 recovery browser | `npm exec --no -- vitest run --project integration tests/integration/password-recovery.test.ts && npm exec --no -- playwright test tests/e2e/password-recovery.spec.ts --project=chromium` | Known/unknown differ, replay works, invalid context mutates, access bypass, token artifact, or cleanup leak | T-01-27 through T-01-30 |
| 01-09-01 SMTP checkpoint | `npm exec --no -- vitest run --project unit tests/setup/test-target-guard.test.ts` | Wrong project, unverified/not-controlled domain, paid requirement, secret exposure, or missing owner confirmation | T-01-31, T-01-32, T-01-SC |
| 01-09-02 live email | `npm exec --no -- vitest run --project integration tests/integration/email-delivery.test.ts && npm exec --no -- playwright test tests/e2e/email-delivery.spec.ts --project=chromium` | No received message, wrong sender/recipient, synthesized link, invented cooldown, enumeration, or token/credential artifact | T-01-31 through T-01-34 |
| 01-10-01 settings | `npm exec --no -- vitest run --project integration tests/integration/account-session.test.ts && npm exec --no -- playwright test tests/e2e/profile-access.spec.ts --project=chromium` | Immutable fact changes, cross-mutation, password persistence, authority change, or tracer regression | T-01-35, T-01-36 |
| 01-10-02 sign-out order | `npm exec --no -- vitest run --project integration tests/integration/account-session.test.ts` | Success/cookie clear before revoke absence, failure logs out/removes retry, revoked operation succeeds, or expiry loops | T-01-37, T-01-38 |
| 01-10-03 account browser | `npm exec --no -- vitest run --project integration tests/integration/account-session.test.ts && npm exec --no -- playwright test tests/e2e/account-session.spec.ts --project=chromium` | UI/live session disagree, password leak, sign-out ordering/failure/retry/expiry/accessibility/cleanup fails | T-01-35 through T-01-38 |
| 01-11-01 owner recovery spike | `npm exec --no -- vitest run --project integration tests/spikes/mfa-recovery-order.test.ts` | Wrong target, direct auth-table/fabricated evidence, no absence-before-delete proof, stale access, or ambiguity | T-01-39 through T-01-42 |
| 01-11-02 recovery decision | `npm exec --no -- vitest run --project integration tests/spikes/mfa-recovery-order.test.ts` | GO without passing proof, ambiguous factor scope, missing in-person/no-retention acceptance, or no explicit selection | T-01-39 through T-01-42 |
| 01-11-03 owner recovery implementation | `npm exec --no -- vitest run --project integration tests/integration/owner-mfa-recovery.test.ts && npm exec --no -- playwright test tests/e2e/sign-in-mfa.spec.ts --project=chromium` | Precondition bypass, delete before absence, ID/secret retention, public import, old access, or no fresh TOTP | T-01-39 through T-01-42 |
| 01-12-01 visual primitives | `npm run lint && npm run typecheck && npm run build` | Static/build failure, new design dependency, invented route, color/hover-only state, or weakened result semantics | T-01-43 through T-01-45 |
| 01-12-02 UI matrix/a11y | `npm exec --no -- playwright test tests/e2e/ui-state-matrix.spec.ts tests/e2e/accessibility.spec.ts --project=chromium` | Missing E01-E22 state/dismissal, serious/critical axe issue, keyboard/focus/reflow/zoom failure, or arbitrary sleep | T-01-43 through T-01-46 |
| 01-12-03 phase journey | `npm exec --no -- playwright test tests/e2e/phase-access.spec.ts --project=chromium` | UI-only denial, no hosted/live evidence, false checkpoint completion, future surface, or cleanup leak | T-01-43 through T-01-46 |
| 01-13-01 trusted admin boundary | `npm exec --no -- vitest run --project integration tests/integration/admin-provisioning.test.ts` | Wrong target/identity/unverified email/conflicting role/public call mutates access, duplicate assignment/audit, secret output, zero tests, or nonzero exit | T-01-48 through T-01-50 |
| 01-13-02 owner assignment command | `npm exec --no -- vitest run --project integration tests/integration/admin-provisioning.test.ts && npm run typecheck` | Mutation without exact target-bound confirmation, ambiguous arguments, browser/HTTP reachability, type failure, secret output, zero tests, or nonzero exit | T-01-48 through T-01-50 |
| 01-14-01 application status contract | `npm exec --no -- vitest run --project integration tests/integration/registration.test.ts && npm run lint && npm run typecheck` | Cross-owner read, pending/rejected access, requested-role destination, private-field leak, auto-poll, contradictory approval, zero tests, or nonzero exit | T-01-17, T-01-51 |
| 01-14-02 applicant status browser | `npm exec --no -- vitest run --project integration tests/integration/registration.test.ts && npm exec --no -- playwright test tests/e2e/applicant-access.spec.ts --project=chromium` | Access denial fails, refresh/Continue/D-04 distinction fails, private reason leaks, unsolicited redirect, accessibility/cleanup failure, zero tests, or nonzero exit | T-01-17, T-01-51 |
| 01-15-01 MFA actions | `npm exec --no -- vitest run --project integration tests/integration/sign-in-mfa.test.ts && npm run typecheck` | Unvalidated factor/challenge/code, aal1/wrong-role/revoked admin access, destructive retry, secret persistence, type failure, zero tests, or nonzero exit | T-01-21, T-01-22 |
| 01-15-02 MFA surfaces/browser | `npm exec --no -- vitest run --project integration tests/integration/sign-in-mfa.test.ts && npm exec --no -- playwright test tests/e2e/sign-in-mfa.spec.ts --project=chromium` | D-22–D-25 behavior absent, direct admin access below aal2, manual-key/focus failure, reset action, secret artifact, cleanup failure, zero tests, or nonzero exit | T-01-21, T-01-22 |

Every task command includes a concrete failing condition in its PLAN. No task uses a generic `npm test` alias or an invented currently-existing target; test/config files are created by the ordered prerequisite tasks before their commands run.

## Blocking human and external checkpoints

| Checkpoint | Preconditions | Required completion evidence | Honest failure outcome |
|---|---|---|---|
| Package/CLI/browser legitimacy (01-01) | Registry metadata available | Explicit approval of exact pins/provenance/integrity and Chromium-only asset scope | No install/configuration |
| Hosted schema push (01-03) | Additive CLI-created migration and red pre-push specs | Explicit approval for exact diff/commands/project ref/compensation plan | Return to migration authoring; no push |
| Custom SMTP (01-09, wave 10) | Plan 12 completed; owner-controlled no-cost domain and Resend free-tier access | DNS verified, SMTP configured only on test project, mailbox available, no spend, real received-message/link evidence | FR-AUTH-01/05 email delivery remains blocked/unavailable |
| Owner MFA recovery (01-11, wave 10) | Plan 12 completed; passing supported-API revoke→absence→delete spike | Explicit NO-GO/single-factor/all-TOTP selection; GO also requires in-person ID+email verification and no ID retention | Keep reset unavailable; do not create/call executable reset |

## Threat-to-test register

| Threat refs | Primary automated evidence | Required disposition result |
|---|---|---|
| T-01-01, T-01-SC | Registry metadata, lock review, runner/version/config gates | Supply-chain/provenance threat mitigated before execution |
| T-01-02, T-01-08, T-01-46 | `test-target-guard.test.ts`, pre-push guard, cleanup absence | Wrong hosted target and fixture spoofing fail closed |
| T-01-03 | Target/cleanup unit tests plus every hosted suite's run-ID cleanup | Privileged fixture authority never becomes product evidence |
| T-01-04 through T-01-07 | Foundation schema/access integration suites | RLS/grants/current access/live session/metadata/race threats mitigated |
| T-01-09, T-01-10 | Human push gate, live catalog/access suite, generated-type check | Remote tampering/drift blocked or detected |
| T-01-11 through T-01-14 | Mandatory profile tracer plus profile unit/integration | BOLA/revoked access/input/error disclosure denied |
| T-01-15, T-01-16, T-01-18 | Registration/confirmation unit and integration checks plus email delivery | Signup privilege, confirmation-token, duplicate-submit, and resend abuse mitigated |
| T-01-17, T-01-51 | Application-status integration/E2E | Applicant DTO disclosure and requested/stale-role continuation escalation denied |
| T-01-19, T-01-20 | Sign-in/role-routing unit and integration checks | Credential routing, current role/status/session, and direct-operation boundaries mitigated |
| T-01-21, T-01-22 | MFA integration/E2E | aal2 and TOTP-secret/factor boundaries mitigated |
| T-01-23 through T-01-26 | Decision unit/integration race and admin E2E | Admin auth, immutable decision, disclosure, and audit threats mitigated |
| T-01-27 through T-01-30 | Password recovery unit/integration/E2E and live email | Enumeration, token spoof/tamper, and post-reset escalation mitigated |
| T-01-31 through T-01-34 | SMTP checkpoint plus real received-message/browser tests | Sender spoof, secret leak, false delivery claim, resend abuse mitigated |
| T-01-35 through T-01-38 | Account/session integration and browser failure injection | Settings tamper/secret leak/live-session spoof/sign-out repudiation mitigated |
| T-01-39 through T-01-42 | Bounded recovery spike, human scope decision, conditional integration/E2E | Requester spoof, owner-script escalation, order tamper, identity leak mitigated or reset stays unavailable |
| T-01-43 through T-01-46 | UI state/axe/reflow/phase access suites | Feedback disclosure, visual-route escalation, unusable-state denial, and fixture spoofing mitigated |
| T-01-47 | Guarded readiness integration plus owner setup evidence | Hosted isolation/config/version/free-allocation/no-cost risk is blocked before mutation |
| T-01-48 through T-01-50 | Trusted administrator assignment integration and command tests | Target/identity spoofing, assignment escalation, and unrecorded assignment fail closed |

All high/critical threats have `mitigate` disposition and blocking executable evidence. There are no accepted or transferred high/critical Phase 01 threats.

## UI-SPEC executable coverage

`tests/e2e/ui-state-matrix.spec.ts` must encode the exact approved matrix:

- Empty: E01, E02, E03, E04, E05, E06, E07, E08, E09, E10, E12, E13, E14, E15, E16, E17, E19, E20, E22.
- Loading: E01-E22.
- Error: E01-E22.
- Populated: E04, E14, E17, E19, E22.
- Partial: the same surface set as Empty.
- Overflow: E01-E22.
- Zero/one/many: E17 only.
- Long text: E01-E22.
- Explicit non-collection dismissals: E04 (one current status), E14 (one setup workflow), E19 (one selected applicant/role), E22 (shared feedback pattern).

`tests/e2e/accessibility.spec.ts` must fail for any serious/critical axe issue or broken label, heading, table/dialog semantic, keyboard order, focus visibility/trap/restore, status/error announcement, 320 CSS-pixel reflow, 200% zoom, reduced-motion, or clipped primary action.

## Flagged edge assumptions

The deterministic edge report has no resolved rows. The following remain visibly flagged until the named hosted evidence passes; passing evidence may classify/resolve them in the execution summary but planning does not silently assume an outcome:

| Requirement | Edge class | Evidence owner |
|---|---|---|
| FR-AUTH-01 | concurrency | registration integration/E2E |
| FR-AUTH-02 | concurrency | application-decision integration/E2E |
| FR-AUTH-03 | concurrency | trusted administrator assignment integration/command tests |
| FR-AUTH-04 | adjacency, empty, ordering, concurrency | foundation access, tracer, sign-out integration/E2E |
| FR-AUTH-05 | unclassified | password recovery and signed-in password integration/E2E; remains explicitly tracked if no classification emerges |
| FR-AUTH-06 | unclassified | account/settings integration/E2E and phase review; remains explicitly tracked if no classification emerges |
| FR-ROLE-04 | adjacency, empty, ordering, idempotency, concurrency | foundation access and admin-decision integration/E2E |

## Phase completion sequence

1. Pass package legitimacy and Wave 0 guard/config tests.
2. Author migration/specs, approve the exact one-way push, push only to `hoshihrcjuklyyhacktd`, pass live schema/access tests, generate/typecheck types.
3. Pass the mandatory `01-04` real profile tracer before any expansion.
4. Execute independent post-tracer lanes by dependency: Plans 05 and 13; Plan 06; Plans 08, 14, and 15; then Plans 07 and 10.
5. Run wave-9 Plan 12 UI/state/accessibility convergence after Plans 07, 10, 14, and 15; its phase-wide test must report the SMTP and owner-recovery sub-journeys as omitted evidence without depending on their human/service gates.
6. After Plan 12 completes, run wave-10 Plans 09 and 11 in parallel: missing OI-003 inputs block only Plan 09's live delivery evidence; Plan 11 implements owner recovery only after passing supported-order evidence and explicit factor-scope GO, otherwise D-09/OI-004 reset remains unavailable without changing FR-AUTH-05 password coverage.
7. Re-run static and targeted suites:

   - `npm run lint`
   - `npm run typecheck`
   - `npm run build`
   - `npm exec --no -- vitest run --project unit`
   - `npm exec --no -- vitest run --project integration`
   - `npm exec --no -- playwright test tests/e2e/profile-access.spec.ts tests/e2e/applicant-access.spec.ts tests/e2e/sign-in-mfa.spec.ts tests/e2e/admin-applications.spec.ts tests/e2e/password-recovery.spec.ts tests/e2e/email-delivery.spec.ts tests/e2e/account-session.spec.ts tests/e2e/ui-state-matrix.spec.ts tests/e2e/accessibility.spec.ts tests/e2e/phase-access.spec.ts --project=chromium`

Phase status can change from `draft` only when all applicable gates pass and every blocking human checkpoint has recorded evidence. Plan 09 or Plan 11 incompletion prevents a full Phase 01 completion claim but does not invalidate completed independent settings, sign-out, UI, accessibility, or role/access implementation.
