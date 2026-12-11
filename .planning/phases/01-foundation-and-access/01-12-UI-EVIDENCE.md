# Plan 01-12 UI evidence

The [UI specification](01-UI-SPEC.md#explicit-state-requirements) lists 132 applicable state and surface pairs plus four explicit collection dismissals. These account for the 136 entries referenced by the plan.

| State | Applicable surfaces | Count |
|---|---|---:|
| Empty | E01–E10, E12–E17, E19–E20, E22 | 19 |
| Loading | E01–E22 | 22 |
| Error | E01–E22 | 22 |
| Populated | E04, E14, E17, E19, E22 | 5 |
| Partial | E01–E10, E12–E17, E19–E20, E22 | 19 |
| Overflow | E01–E22 | 22 |
| Zero, one, many | E17 | 1 |
| Long text | E01–E22 | 22 |
| Collection dismissals | E04, E14, E19, E22 | 4 |

| Surface | Browser coverage |
|---|---|
| E01 Registration | [Public matrix][public] and [accessibility][a11y] exercise empty and partial inputs, a pending submission, linked validation errors, the allowed roles, long values, and reflow. |
| E02 Confirmation waiting | [Public matrix][public] and [accessibility][a11y] exercise the blank and partial email field, submission pending, linked validation, provider failure, retained email, and reflow. [Plan 01-09](01-09-SUMMARY.md) records live resend and cooldown. |
| E03 Sign-in | [Public matrix][public] and [accessibility][a11y] exercise blank and partial inputs, pending and failed sign-in, retained email, cleared password, and reflow. |
| E04 Application status | [Cross-role journey][journey] exercises initial loading, retained pending status during refresh, missing and unavailable data, current role and status, approved continuation, one application, and a long plain-text rejection reason at narrow width and zoom. |
| E05 Password reset request | [Public matrix][public] and [accessibility][a11y] exercise blank and partial input, pending request, linked validation and retry, full email values, and reflow. |
| E06 Password reset form | [Password recovery][recovery] and the [cross-role journey][journey] exercise empty password fields, mismatch and clearing, pending update with a valid recovery session, and zoom and reflow. |
| E07 Invalid reset link | [Public matrix][public] and [password recovery][recovery] exercise absent, invalid, and consumed authorization, stable guidance without password inputs, pending navigation to a fresh request, and reachable controls at zoom. |
| E08 Profile editor | [Account session][settings] exercises loading, saved-name initial value, pending save, invalid and retained edits, an unavailable read, and a long input at zoom. |
| E09 Account facts | [Account session][settings] exercises loading and missing records, unavailable reads and retry, authoritative read-only facts, and wrapping a long email at zoom. |
| E10 Password change | [Account session][settings] exercises blank fields, validation and linked errors, secret clearing, pending change, and reflow. |
| E11 Account menu and sign-out | [Account session][settings] exercises Enter, Space, Escape and focus restoration, pending and failed sign-out, visible retry, and narrow and zoomed controls. |
| E12 Session expiry | [Public matrix][public] and [account session][settings] exercise focused expiry instructions, cleared fields and discarded edits, pending retry, invalid credentials, and reflow. |
| E13 Restricted account | [Public matrix][public] and the [cross-role journey][journey] exercise the restricted notice, available recovery actions, pending and failed sign-out, and its narrow and zoomed layout. |
| E14 TOTP setup | [Administrator states][admin] exercises empty setup, pending enrollment and verification, QR and manual key, QR fallback, invalid code, and selectable manual key and action reflow. One factor setup is asserted. |
| E15 TOTP challenge | [Administrator states][admin] exercises a blank code, an incomplete code, invalid verification, pending verification, approved access, and zoomed controls. |
| E16 Lost-authenticator help | [Administrator states][admin] exercises access loading, fixed guidance and unavailable recovery, keyboard disclosure, and a reachable return link and help at zoom. |
| E17 Pending applications | [Administrator states][admin] exercises the five-row loading state, provider errors, incomplete data, zero, one, and multiple records, desktop headings, mobile labels, and reflow of a long row. |
| E18 Application detail | [Administrator states][admin] exercises initial loading, controlled read failure and retry, denied access, long name and rejection reason, plain text, and zoomed actions. |
| E19 Approval | [Administrator states][admin] exercises blank and retained reason, one applicant and role, pending approval with Escape disabled, retry after failure, keyboard focus order and restoration, and zoom and reflow. |
| E20 Rejection | [Administrator states][admin] exercises empty and whitespace-only reasons, linked validation and retention, pending submission, a long reason at zoom, and read-only persisted feedback. |
| E21 Role homes | [Account session][settings] and the [cross-role journey][journey] exercise authorization loading, verified role routing and denial, approved-role guidance, and zoomed account actions. |
| E22 Shared structure and feedback | [Public matrix][public] and [accessibility][a11y] exercise one leading heading and one main landmark, fixed reading order, pending and error feedback, linked field errors, retained input, and reflow. The structure is asserted as a single page shell. |

The Chromium checks exercise 320 CSS pixels, 200% CSS content zoom, keyboard and focus behavior, and axe. The checkpoint also records the earlier Chrome toolbar zoom checks.

## Human review

On November 21, 2026, the project owner reported reviewing Phase 1 and approved it. This records the Plan 01-12 Task 2 human-review decision. The approval was at phase level.

## Verification

The November 19 working-tree run used Node.js 24.22.1, npm 11.19.1, Playwright 1.65.0, Chromium 159.0.8154.6, and the guarded `eCSkwela-test` project (`hoshihrcjuklyyhacktd`). Lint, Next type generation and TypeScript, 48 unit tests, and all 16 hosted integration tests passed. Across the full Chromium run and targeted reruns, all 37 routine browser cases passed. The live email case remained opt-in and retains its [Plan 01-09 evidence](01-09-SUMMARY.md).

The default Turbopack build could not bind its internal port in this execution environment. The browser runs used a Webpack production build via a temporary Playwright configuration. The first hosted browser run exposed assertions that included Next.js's route announcer and a hidden cached route. Scoping the selectors to the active main region resolved those failures. Centering the controls before the 200% viewport measurement resolved a fractional-pixel intersection failure while preserving the full-visibility assertion.

The final administrator rerun passed both the state and stale-decision browser tests after separating the approval and rejection controls on desktop and stacking them with a visible gap on narrow screens. Review captures used disposable fixtures at 1280 and 320 CSS pixels. The captures are unavailable at the recorded temporary location.

### Redesigned branch

Source commit `897a7344b02c20e39e1117675cc4f6aae4b9ce52` was checked with Node.js 24.22.1, npm 11.19.1, and Playwright 1.65.0 with Chromium 159.0.8154.6. `npm run lint`, `npm run typecheck`, and `npm run test:unit` passed, including 97 unit tests. The hosted migration ledger on `eCSkwela-test` (`hoshihrcjuklyyhacktd`) matched all 13 source migrations. The read-only catalog query passed all 14 checks on that test project.

Playwright ran the full Chromium project with its Webpack production build. All 45 routine cases passed in 5.9 minutes. The opt-in actual-mail test was skipped. Chromium crashed before assertions in the sandbox on the first attempt. The passing run used the same tests outside the sandbox against the isolated project with a disposable provisioning operator and run-scoped fixtures.

The initial hosted integration run lacked a registered fixture operator. With one registered, `npm run test:integration` passed 17 of 19 cases. Hosted Auth returned HTTP 429 during the sign-in/MFA file. Both cases passed with `npm run test:integration -- --maxWorkers=1 tests/integration/sign-in-mfa.test.ts` after the browser run. All 19 hosted cases have passing results across the runs. The scoped cleanup removed the disposable operator; a read-only query confirmed zero remaining identity, operator, and session records for that fixture.

The November 21 [demo release workflow](https://github.com/noelorph/eCSkwela/actions/runs/44887584803) passed on `7728314140a7fc0a4ccbe80c2356272a27575af7`, before the redesigned branch. Current demo release and actual email acceptance follow [OI-003](../../../OPEN_ITEMS.md#oi-003), [OI-015](../../../OPEN_ITEMS.md#oi-015), and [OI-024](../../../OPEN_ITEMS.md#oi-024).

[public]: ../../../tests/e2e/ui-state-matrix.spec.ts
[a11y]: ../../../tests/e2e/accessibility.spec.ts
[journey]: ../../../tests/e2e/phase-access.spec.ts
[recovery]: ../../../tests/e2e/password-recovery.spec.ts
[settings]: ../../../tests/e2e/account-session.spec.ts
[admin]: ../../../tests/e2e/admin-ui-states.spec.ts
