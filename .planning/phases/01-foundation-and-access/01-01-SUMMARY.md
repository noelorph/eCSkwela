---
phase: 01-foundation-and-access
plan: 01
subsystem: testing
tags: [vitest, playwright, supabase, test-isolation]
provides:
  - Pinned Phase 1 toolchain and isolated test projects
  - Fail-closed hosted target and run-scoped fixture boundary
affects: [foundation-and-access]
tech-stack:
  added: [zod@4.6.7, vitest@4.1.12, '@playwright/test@1.65.0', '@axe-core/playwright@4.14.0', Supabase CLI 3.2.0]
key-files:
  created: [vitest.config.mts, playwright.config.ts, supabase/config.toml, tests/support/hosted-project.ts, tests/integration/hosted-readiness.test.ts]
  modified: [package.json, package-lock.json]
requirements-completed: [FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-04, FR-AUTH-05, FR-AUTH-06, FR-ROLE-04]
coverage:
  - id: D1
    description: Guard the hosted project and fixture run ownership
    verification:
      - kind: unit
        ref: tests/setup/test-target-guard.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Verify read-only readiness of the isolated Free plan project
    verification:
      - kind: integration
        ref: tests/integration/hosted-readiness.test.ts
        status: pass
    human_judgment: false
completed: 2026-11-19
status: complete
---

# Plan 01-01 — Test tooling and hosted readiness

Pinned the approved dependencies and enabled separate unit, hosted integration, and Chromium E2E runners. Hosted test startup and privileged fixture operations reject every target other than `hoshihrcjuklyyhacktd`.

## Evidence

- Compared all four npm lockfile integrities with the approved registry metadata. Verified the Supabase CLI 3.2.0 archive against the official SHA-256 and validated the CLI-generated `supabase/config.toml`.
- `npm run lint`, `npm run typecheck`, and `npm run test:unit` passed on macOS 14.5, Node 24.22.1, and npm 11.19.1. The unit suite passed all 14 cases.
- The owner approved isolated no-cost testing on the existing Free plan. The dashboard listed production and test as separate projects, showed the approved test callback, and reported 25.28 MB of test database usage against 0.5 GB, with zero reported egress and monthly active users.
- The owner ran `npm run test:integration -- tests/integration/hosted-readiness.test.ts` against test Postgres `17.12.0.000` and Auth `v2.198.0`. One file and one test passed. The project gateway logs independently returned HTTP 200 for Auth health and settings. The readiness run made no fixture writes.
- Chromium Headless Shell `158.0.8127.18` revision `1254` and FFmpeg revision `1013` were present. The browser reported its pinned version and exited with `SIGTRAP` when launched by Playwright in the agent session. Browser execution remains unverified.

## Commit

- `a9a0afc` — Approved toolchain, runner configuration, and hosted target and fixture safeguards.

## Next plan

Plan 01-02 can prepare an additive migration and its integration specifications. Applying the migration remains subject to Plan 01-03's explicit approval.
