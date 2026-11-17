# Testing standards

[REQUIREMENTS.md](../REQUIREMENTS.md) owns acceptance criteria. Use the smallest test that proves the behaviour; exercise real boundaries in integration and browser tests.

## Current commands

Run from the repository root using [TECH_STACK.md's toolchain](../TECH_STACK.md). Restore lockfile dependencies with `npm ci` during authorised setup.

```sh
npm run lint
npm exec --no -- next typegen
npm exec --no -- tsc --noEmit
npm run build
```

- Run type generation before `tsc`; `src/app/layout.tsx` uses generated helpers. This loads Next.js configuration and writes ignored files.
- Run lint separately from build. Neither proves behavioural correctness.
- Clean builds fetch Geist fonts through `next/font/google`; allow outbound Google Fonts requests as well as npm downloads.
- Only lint and build verification scripts exist. Vitest, Playwright, and axe are approved but unconfigured; dependencies, browser assets, and suites remain pending. `npm test` is unavailable.

## Proposed test setup

Tool installation and configuration need a separate approved task. Pin compatible versions, commit the lockfile, and follow installed Next.js testing guides.

- Separate [Vitest projects](https://vitest.dev/guide/cli#project) `unit` and `integration`; exclude Playwright specs. Use Node for backend and worker rules; add a DOM environment only for component tests that need it.
- Point the application and worker at the isolated test environment and configure Playwright's base URL. Run the worker for queued workflows. Prefer a built application for acceptance runs and record development-server use.
- Include `@axe-core/playwright`. Agree reference browsers, hardware, and network conditions before acceptance measurements.

After setup defines those projects:

| Check | Command |
| --- | --- |
| Unit tests | `npm exec --no -- vitest run --project unit` |
| Hosted integration tests | `npm exec --no -- vitest run --project integration` |
| Browser workflows | `npm exec --no -- playwright test` |

`--no` refuses [npm's install prompt](https://docs.npmjs.com/cli/v11/commands/npm-exec/). Report missing tooling or environment configuration as unverified.

## Test structure and conventions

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
- Separate test credentials, Auth users, Storage, and Queues. Include different owners, restricted accounts, and administrator sessions both with and without MFA. Prove access rules using ordinary clients; use privileged clients only for fixture setup and inspection.
- Isolate fixtures by run and clean up only that run's records. Destructive resets need task authorisation and target verification; preserve demonstration data and the real spending ledger.
- Keep credentials and session state out of Git; inspect logs, traces, and screenshots for private data before sharing.
- Mock AI in routine suites. Live checks follow the [spending and test arrangement](../SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) and [ADR-009](../adr/ADR-009-shared-ai-spending-ledger.md); fixture budgets grant no spending permission.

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
- [CI workflow](../../.github/workflows/ci.yml) defines the `Checks` job for pull requests and pushes to `main`. It uses Ubuntu, pinned Node.js/npm versions, cached npm downloads, and `npm ci`, then runs the current commands above. New commits cancel superseded runs on the same ref.
- Initial CI needs no project secrets and performs no hosted integration or paid AI checks. Behavioural suites remain pending the test setup above; add them when implemented. Restrict future hosted credentials to trusted runs and keep paid AI outside routine CI.
- After the workflow is committed and pushed, check its first GitHub Actions run. A repository owner must enable Actions if repository policy disables it. To enforce checks before merging, select `Checks` in the `main` branch protection or ruleset after its first run; the workflow alone does not prevent merges.

## References

- [GitLab frontend testing standards](https://docs.gitlab.com/development/testing_guide/frontend_testing/): meaningful assertions, regression tests, and behaviour-focused coverage.
- [Playwright best practices](https://playwright.dev/docs/best-practices) and [accessibility testing](https://playwright.dev/docs/accessibility-testing).
- [Next.js testing guidance](https://nextjs.org/docs/app/guides/testing): use browser tests for async Server Component workflows; use the installed version's guides during setup.
