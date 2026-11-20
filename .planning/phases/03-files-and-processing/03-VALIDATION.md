---
phase: "03"
slug: files-and-processing
status: planned
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-19"
---

# Phase 3 validation strategy

The existing Vitest unit/integration and Chromium Playwright projects cover the planned checks. Each task creates or extends its named suite and reuses the target and fixture guards. Reproduce the guarded local application launch for transfer tests and the isolated Node worker launch for processing tests. Run the focused command after its task and verify the labelled PDF tracer before expansion. Commands and outcomes below refer to future execution. Generate large boundary samples during the test run and scope hosted records, objects and queue deliveries to their fixture run.

| Task | Wave | Requirements | Threats | Evidence | Automated command | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 03-01-01 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01, T-03-02 | Additive SQL, scoped grants and target guard | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Pending |
| 03-01-02 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01 | Exact ref, batch, private bucket and owner approval | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Pending |
| 03-01-03 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01, T-03-02 | Live ledger, catalog, RLS, Storage/queue and prior version checks | `npm run test:integration -- tests/integration/phase-03-schema.test.ts && npm run typecheck` | Pending |
| 03-02-01 | 2 | FR-COURSE-03 | T-03-13 | Bounded upload, verified metadata and incomplete transfer handling | `npm run test:integration -- tests/integration/private-files.test.ts -t 'private upload'` | Pending |
| 03-02-02 | 2 | FR-COURSE-04 | T-03-14 | Same original bytes, cross-owner, direct and revoked denial | `npm run test:integration -- tests/integration/private-files.test.ts` | Pending |
| 03-03-01 | 3 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-04 | Real job admission, idempotency and scoped status, worker and result | `npm run test:integration -- tests/integration/authoring-jobs.test.ts && npm run typecheck` | Pending |
| 03-03-02 | 3 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-03, T-03-04 | PDF upload, progress, original and confirmation in the same Lessons tab | `npm run test:e2e -- tests/e2e/phase-03-import-tracer.spec.ts --project=chromium` | Pending |
| 03-04-01 | 4 | NFR-PERF-03 | T-03-05 | Crash, restart, token fencing, duplicate delivery, budget and CPU exit | `npm run test:integration -- tests/integration/authoring-recovery.test.ts` | Pending |
| 03-04-02 | 4 | NFR-PERF-03 | T-03-05, T-03-06 | Cancellation, deadline, latest-only reentry, polling and retry versus replacement | `npm run test:e2e -- tests/e2e/authoring-job-recovery.spec.ts --project=chromium` | Pending |
| 03-05-01 | 4 | FR-COURSE-02 | T-03-09, T-03-10 | Video byte cap, identity, 200/206/416, archived and denied transfers | `npm run test:integration -- tests/integration/private-files.test.ts` | Pending |
| 03-05-02 | 4 | FR-COURSE-02 | T-03-09, T-03-10 | Single format chooser, media controls in Lessons, pinned playback, manual assessment and ordered text | `npm run test:e2e -- tests/e2e/private-video.spec.ts --project=chromium` | Pending |
| 03-06-01 | 5 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-07 | Five representative variants, physical limits, malformed and unreadable cases | `npm run test:integration -- tests/integration/document-extraction.test.ts` | Pending |
| 03-06-02 | 5 | FR-COURSE-04 | T-03-08 | Warnings, corrected extraction, prefilled new lesson and earlier source access | `npm run test:e2e -- tests/e2e/extraction-review.spec.ts --project=chromium` | Pending |
| 03-07-01 | 6 | FR-COURSE-02–04, NFR-PERF-03 | T-03-11, T-03-12 | Integrated acceptance and preserved Phase 2 evidence | `npm run lint && npm run typecheck && npm run build && npm run test:unit && npm run test:integration && npm run test:e2e -- --project=chromium` | Pending |
| 03-07-02 | 6 | FR-COURSE-02–04, NFR-PERF-03 | T-03-12 | Reference conditions, keyboard and screen reader, fixtures and Phase 4 handoff | `npm run test:e2e -- tests/e2e/phase-03-import-tracer.spec.ts tests/e2e/extraction-review.spec.ts tests/e2e/private-video.spec.ts --project=chromium` | Pending |

## Source milestone evidence

| Source gate | Evidence for execution |
| --- | --- |
| OI-013, OI-022, OI-023 | Verify pinned tooling and worker assets, reproducible application and worker launch, exact test project separation, provider versions and free allocation before affected hosted work. |
| OI-016, OI-019, OI-020 | Verify protected file handling before real asset use, deployed job recovery before queued acceptance, and parser/OCR setup before representative imports. |
| OI-005, OI-025, OI-026 | Record reference setup and fixture versions. Include valid, rejected, unreadable, failed, timed-out and cancelled work. Check actual video/seek and caption behaviour, safe rendering, and applicable keyboard, screen reader and essential visual description evidence. |
| OI-009, OI-011, OI-012 | Require reviewed lessons, manual assessments and professor-supplied course policies for real publication and content-dependent acceptance. Label functional role fixtures. |
| OI-021, OI-027 | Phase 4 owns real generation, the separate two-minute active AI limit within the shared authoring deadline, and successful live integration evidence under the spending controls. |

Record the commit, hostname or project ref, versions, workload, browser, role, data scope and result for each check. Attribute unresolved milestones to [OPEN_ITEMS.md](../../../OPEN_ITEMS.md). Fixture timings, automated accessibility checks and manual reference evidence each support the criteria they actually exercise.
