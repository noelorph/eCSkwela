# Testing standards

[REQUIREMENTS.md](../REQUIREMENTS.md) owns acceptance criteria. Use the smallest test that proves the behaviour; exercise real boundaries in integration and browser tests.

## Current commands

Run from the repository root using [TECH_STACK.md's toolchain](../TECH_STACK.md). Restore lockfile dependencies with `npm ci` during authorised setup.

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run build
```

- `npm run typecheck` runs `next typegen` before `tsc --noEmit`. The application uses generated layout and route types. Type generation loads the Next.js configuration and writes ignored files.
- Run lint and unit tests separately from build. Use the hosted suites for workflows that depend on the database or Auth, and the local smoke suite for its anonymous browser checks.
- Clean builds fetch Geist fonts through `next/font/google`; allow outbound Google Fonts requests as well as npm downloads.

<a id="proposed-test-setup"></a>

## Test setup

| Check | Command |
| --- | --- |
| Unit tests | `npm run test:unit` |
| Hosted and local integration tests | `npm run test:integration` |
| Local document extraction only | `npm exec --no -- vitest run --project document-integration` |
| Hosted Chromium browser workflows | `npm run test:e2e` |
| Local Chromium smoke tests | `npm run test:e2e:smoke` |

- Vitest separates `unit`, `integration`, and `document-integration`. The hosted `integration` project includes bounded spikes and checks the isolated target before running. The `document-integration` project runs the parser and OCR locally with fixtures and needs no hosted credentials. See [vitest.config.mts](../../vitest.config.mts).
- The worker lane unit tests and local document extraction tests need permission to listen on and connect to `127.0.0.1` over TCP. If a sandbox reports `listen EPERM`, rerun the affected suite in an environment that permits loopback sockets. See the [worker lane tests](../../worker/__test__/authoring-lane.test.ts) and [document extraction tests](../../tests/integration/document-extraction.test.ts).
- Install the pinned Chromium assets with `npm exec --no -- playwright install chromium`. Playwright builds and starts the application against the hosted test project and includes axe checks. Set `ECSKWELA_TEST_BUILD=webpack` if the execution environment cannot start the default Turbopack build, and record the build variant. See [playwright.config.ts](../../playwright.config.ts) and the [accessibility helper](../../tests/support/accessibility.ts).
- Agree reference browsers, hardware, and network conditions before acceptance measurements. Pin new tooling through the lockfile and follow the installed Next.js testing guides.

### Chromium smoke tests

The smoke suite exercises anonymous routes and pending feedback using placeholder Supabase settings. It starts a production server at `http://127.0.0.1:3102` from the existing build. Run these commands from the repository root. See the [smoke configuration](../../playwright.smoke.config.ts) and [smoke specs](../../tests/e2e/smoke).

```sh
npm exec --no -- playwright install --only-shell chromium
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1 \
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_smoke_placeholder \
  npm run build
npm run test:e2e:smoke
```

## Test structure and conventions

- Keep feature and worker unit tests beside their modules. Cross-feature unit tests live in `tests/unit/`. Vitest discovers both source trees and the central suites.
- Colocate unit tests as `*.test.ts`/`*.test.tsx`; use `tests/integration/*.test.ts`, `tests/e2e/*.spec.ts`, and `tests/fixtures/` for hosted tests, browser workflows, and samples. Create directories when needed.
- Name the condition and outcome, for example `refuses a stale preview without replacing the accepted path`. Include a requirement ID in the case or suite.
- Arrange, act through the supported interface, and assert results and stored effects. Specify expected values independently of the implementation.
- Add regression cases for bugs when practical. Cover meaningful branches, invalid inputs, and boundaries; trivial prose or formatting edits need no new behavioural tests. No coverage percentage replaces critical cases.
- Isolate cases, control clocks, restore mocks, and clean up fixtures. Mock provider boundaries while exercising real business rules.
- Prefer role and label locators and waiting assertions to fixed sleeps or CSS selectors. Assert observable behaviour.
- Record skipped or flaky cases with a reason and follow-up; preserve initial failures when retries pass.

## Hosted environment and fixtures

- Use hosted `eCSkwela-test` from [TECH_STACK.md](../TECH_STACK.md#approved-supabase-environments) under [ADR-010](../adr/ADR-010-hosted-isolated-test-project.md). Do not start a local Supabase/Docker stack.
- Refuse hosted tests or cleanup unless the configured reference matches that target. Follow [migration and fixture rules](../DATA_MODEL.md#migrations-and-version-history); discover remote-target flags through installed CLI help.
- Supply the test project's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the owner-verified `ECSKWELA_TEST_READINESS` record in the test runner environment. The runner uses `SUPABASE_SERVICE_ROLE_KEY` from the test project for fixture operations and `ECSKWELA_TEST_PROVISIONING_OPERATOR_TOKEN` for administrator fixtures. See the [hosted test guard](../../tests/support/hosted-project.ts).
- Separate test credentials, Auth users, Storage, and Queues. Include different owners, restricted accounts, and administrator sessions both with and without MFA. Prove access rules using ordinary clients; use privileged clients only for fixture setup and inspection.
- Isolate fixtures by run and clean up only that run's records. Destructive resets need task authorisation and target verification; preserve demonstration data and the real spending ledger.
- Keep credentials and session state out of Git; inspect logs, traces, and screenshots for private data before sharing.
- Live Auth email is an opt-in browser check. Use the authorised inbox and private mailbox relay under the approved arrangement. Routine provider-generated test links establish callback behaviour. Actual receipt requires the live email spec and its recorded mailbox evidence. See the [live email spec](../../tests/e2e/email-delivery.spec.ts) and [OI-003](../../OPEN_ITEMS.md#oi-003).
- Mock AI in routine suites. Live checks follow the [spending and test arrangement](../SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) and [ADR-009](../adr/ADR-009-shared-ai-spending-ledger.md); fixture budgets grant no spending permission.

### Hosted file and worker tests

Use the isolated test environment above for the app, worker, and test runner. The SQL-backed cases use the [Supabase CLI](../TECH_STACK.md#existing-package-baseline) with access to `eCSkwela-test`.

- For the hosted private-file and worker integration cases, start a test-configured app before running Vitest. The worker cases require `http://127.0.0.1:<port>`, with `3101` as an example port. Use that exact origin for `APP_ORIGIN` in the app and `ECSKWELA_TEST_APP_BASE_URL` in the runner. Set `SUPABASE_URL` to the same test project as `NEXT_PUBLIC_SUPABASE_URL` and supply the test project's server-only `SUPABASE_SECRET_KEY` to the app. See the [private-file suite](../../tests/integration/private-files.test.ts) and [worker integration suite](../../tests/integration/authoring-jobs.test.ts).
- Playwright starts its own test app. For private-file routes, supply `ECSKWELA_TEST_APP_SUPABASE_SECRET_KEY` in the test runner environment. Playwright passes this value to the app as `SUPABASE_SECRET_KEY`. See the [Playwright configuration](../../playwright.config.ts).
- For worker workflows in Vitest or Chromium, supply the test project secret as `ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY`. Use a secret distinct from the runner's `SUPABASE_SERVICE_ROLE_KEY`. Start with an idle test authoring queue and give the suite exclusive use of it while it launches and stops its own worker. See the [import tracer](../../tests/e2e/phase-03-import-tracer.spec.ts) and [recovery suite](../../tests/integration/authoring-recovery.test.ts).

## Required critical coverage

Cover affected rules with valid, invalid, and concurrent cases under NFR-MAINT-02 and NFR-MAINT-03:

- Access: server, data, and private-file permissions, revoked sessions, MFA, and protected administrative audit records (NFR-SEC-01 through NFR-SEC-05, ADR-008).
- Learning: versioned grading, exact passing boundaries, attempt limits, prerequisites, and duplicate completion protection (FR-ASSESS-01 through FR-ASSESS-04, FR-LEARN-05 and FR-LEARN-06).
- Paths: malformed graphs, catalogue and prerequisite validity, stale acceptance, and equivalent views (FR-PATH-02 through FR-PATH-06).
- Imports: readable, scanned, and mixed PDFs, DOCX/PPTX, limits, unsafe content, provenance, and review invalidation (FR-COURSE-03 through FR-COURSE-07).
- Recovery: worker restart, stale claims and results, duplicate delivery, budget refusal, and one paid attempt per job (NFR-MAINT-03, NFR-PERF-03 and NFR-PERF-04).
- History: revisions, retakes, deletion, and moderation preserve records and derived badges (ADR-005 through ADR-007).
- Journeys: all roles and twelve paths, private-video playback and seeking, mobile layouts, axe checks, and manual keyboard and screen-reader evaluation (FR-DEMO-01, NFR-UX-01 and NFR-UX-02).

## Results and CI

- Record the commit, commands, target, fixtures, runtime and browser versions, requirement IDs, and pass/fail/unverified outcomes. Include failures and timeouts in performance evidence; use REQUIREMENTS.md's thresholds.
- Each AI workflow needs controlled live integration evidence. Faculty review and usability findings require the activities and participants specified in the requirements.
- The `Checks` job runs on pull requests and pushes to `main`. It uses Ubuntu, pinned Node.js/npm versions, and `npm ci`, then runs lint, Next.js type generation, TypeScript, unit tests, and the production build with placeholder Supabase settings. It installs Chromium and runs `npm run test:e2e:smoke` against that build. New commits cancel superseded runs on the same ref. See the [CI workflow](../../.github/workflows/ci.yml).
- The project owner can require `Checks` through the `main` ruleset or branch protection. Keep hosted credentials in trusted runs and paid AI outside routine CI.
- The demo release workflow uses the `demo-auth-release` environment and runs on manual dispatch from `main`. It checks both hosted Auth configurations and exact migration histories against the release commit, checks the demo callback templates, and runs focused callback and hosted Auth integration tests. It inspects selected Auth and password-recovery schema on the demo target. The workflow can apply pending demo migrations using the separate migration credential. It then archives the source commit. Record separate evidence for the application build, deployment, app and worker runtime checks, and full schema and access verification. Use the full recorded SHA when promoting a staged demo build. See the [demo release workflow](../../.github/workflows/demo-release.yml), [release gate](../../scripts/check-release-auth.mjs), and [demo schema checks](../../scripts/check-demo-schema.sql).
- Record the release-gate result, actual email delivery, and browser or manual evidence under their applicable open items. Each check supports its own acceptance criteria. See [OPEN_ITEMS.md](../../OPEN_ITEMS.md).

## References

- [GitLab frontend testing standards](https://docs.gitlab.com/development/testing_guide/frontend_testing/): meaningful assertions, regression tests, and behaviour-focused coverage.
- [Playwright best practices](https://playwright.dev/docs/best-practices) and [accessibility testing](https://playwright.dev/docs/accessibility-testing).
- [Next.js testing guidance](https://nextjs.org/docs/app/guides/testing): use browser tests for async Server Component workflows; use the installed version's guides during setup.
