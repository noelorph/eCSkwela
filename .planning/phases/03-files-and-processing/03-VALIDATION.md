---
phase: "03"
slug: files-and-processing
status: human-verification-pending
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-19"
---

# Phase 3 validation strategy

Vitest and Chromium cover the functional checks below. See the [Plan 03-07 summary](03-07-SUMMARY.md) for run conditions, fixture limits, failures and the Phase 4 handoff. The hosted application and separate worker use the guarded test project and run-owned fixtures.

| Task | Wave | Requirements | Threats | Evidence | Automated command | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 03-01-01 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01, T-03-02 | Additive SQL, scoped grants and target guard | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Passed, 14 target-guard checks ([03-01](03-01-SUMMARY.md)) |
| 03-01-02 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01 | Exact ref, batch, private bucket and owner approval | `npm run test:unit -- tests/setup/test-target-guard.test.ts` | Approved exact SQL and bucket configuration ([03-01](03-01-SUMMARY.md)) |
| 03-01-03 | 1 | FR-COURSE-02–04, NFR-PERF-03 | T-03-01, T-03-02 | Live ledger, catalog, RLS, Storage/queue and prior version checks | `npm run test:integration -- tests/integration/phase-03-schema.test.ts && npm run typecheck` | Passed, 3 hosted cases and typecheck ([03-01](03-01-SUMMARY.md)) |
| 03-02-01 | 2 | FR-COURSE-03 | T-03-13 | Bounded upload, verified metadata and incomplete transfer handling | `npm run test:integration -- tests/integration/private-files.test.ts -t 'private upload'` | Passed in earlier focused hosted file run ([03-02](03-02-SUMMARY.md)) |
| 03-02-02 | 2 | FR-COURSE-04 | T-03-14 | Same original bytes, cross-owner, direct and revoked denial | `npm run test:integration -- tests/integration/private-files.test.ts` | Passed in earlier focused hosted file run ([03-02](03-02-SUMMARY.md)) |
| 03-03-01 | 3 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-04 | Real job admission, idempotency and scoped status, worker and result | `npm run test:integration -- tests/integration/authoring-jobs.test.ts && npm run typecheck` | Passed in guarded hosted runs, including expanded five-format worker case |
| 03-03-02 | 3 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-03, T-03-04 | PDF upload, progress, original and confirmation in the same Lessons tab | `npm run test:e2e -- tests/e2e/phase-03-import-tracer.spec.ts --project=chromium` | Passed in earlier Webpack Chromium run ([03-03](03-03-SUMMARY.md)) |
| 03-04-01 | 4 | NFR-PERF-03 | T-03-05 | Crash, restart, token fencing, duplicate delivery, budget and CPU exit | `npm run test:integration -- tests/integration/authoring-recovery.test.ts` | Focused hosted recovery passed with controlled timing. The independent local contention case passed on its repaired fixture. |
| 03-04-02 | 4 | NFR-PERF-03 | T-03-05, T-03-06 | Cancellation, deadline, latest-only reentry, polling and retry versus replacement | `npm run test:e2e -- tests/e2e/authoring-job-recovery.spec.ts --project=chromium` | Expanded hosted Chromium case passed. It exercised two-editor latest-job adoption and correction preservation, deadline, retry and replacement. |
| 03-05-01 | 4 | FR-COURSE-02 | T-03-09, T-03-10 | Video byte cap, identity, 200/206/416, archived and denied transfers | `npm run test:integration -- tests/integration/private-files.test.ts` | Both hosted file cases passed after the original length-header fix. |
| 03-05-02 | 4 | FR-COURSE-02 | T-03-09, T-03-10 | Single format chooser, media controls in Lessons, pinned playback, manual assessment and ordered text | `npm run test:e2e -- tests/e2e/private-video.spec.ts --project=chromium` | Hosted Chromium passed after synchronizing the uploaded-media save. Verified separate caption and MP4 recovery, pinning, manual assessment, ordered text and safe transcript rendering. |
| 03-06-01 | 5 | FR-COURSE-03, FR-COURSE-04, NFR-PERF-03 | T-03-07 | Five representative variants, physical limits, malformed and unreadable cases | `npm run test:integration -- tests/integration/document-extraction.test.ts` | Passed, 13 current local parser cases and 1 expanded hosted worker case with synthetic fixtures |
| 03-06-02 | 5 | FR-COURSE-04 | T-03-08 | Warnings, corrected extraction, prefilled new lesson and earlier source access | `npm run test:e2e -- tests/e2e/extraction-review.spec.ts --project=chromium` | Hosted Chromium passed with deterministic job output. Verified old-source lookup, stale-save recovery, unreadable source locations and role denial. Revision copying passed in the disposable replay. |
| 03-07-01 | 6 | FR-COURSE-02–04, NFR-PERF-03 | T-03-11, T-03-12 | Integrated acceptance and preserved Phase 2 evidence | `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e -- --project=chromium` | Static checks and default Turbopack build passed. The full 45-case integration run passed before the provenance apply. The final 146-unit run passed after it. Full default Chromium passed 56 cases including all Phase 3 cases. The remaining MFA case passed its focused rerun and opt-in live email was skipped. |
| 03-07-02 | 6 | FR-COURSE-02–04, NFR-PERF-03 | T-03-12 | Reference conditions, keyboard and screen reader, fixtures and Phase 4 handoff | `npm run test:e2e -- tests/e2e/phase-03-import-tracer.spec.ts tests/e2e/extraction-review.spec.ts tests/e2e/private-video.spec.ts --project=chromium` | [Human walkthrough prepared](03-07-SUMMARY.md#human-walkthrough-for-task-2); OI-005, OI-025, OI-026 and OI-029 open |

## Roadmap evidence

| Requirement | Functional coverage | Acceptance evidence still needed |
| --- | --- | --- |
| FR-COURSE-02 | [Phase 02 baseline](../02-authoring-and-learning/02-07-SUMMARY.md), Phase 03 schema pin, protected file ranges and exact 25 MiB check. The private-video journey covers ordered text, playback, seeking, captions, transcript, manual assessment and pinned revisions. | OI-026 reference browsers, prepared media and safe rendering. OI-029 manual keyboard, screen reader and mobile. |
| FR-COURSE-03 | Hosted upload tests check private transfer and draft preservation. Local parser suite covers readable, scanned and mixed PDF, DOCX, PPTX, resource limits, unsupported and malformed inputs. | OI-025 representative material and resource behaviour under OI-005. |
| FR-COURSE-04 | Hosted job and readable-PDF tracer cover original retrieval, page reference, correction and explicit confirmation. Disposable replay checks provenance across revisions. The passing hosted browser case uses deterministic segments for warnings, use in a new lesson and same-draft replacement. | OI-025 reference material and OI-029 human review of status, warnings, correction and confirmation. |
| NFR-PERF-03 | Focused hosted recovery exercised claim fencing, restart, redelivery, expiry, cancellation and stale drafts. The focused local contention case verified serial intake. The passing expanded browser case covers persisted status, reentry and retry. | OI-019 deployed recovery acceptance and OI-028 workload measurements under OI-005. |

## Source milestone evidence

| Source gate | Evidence for execution |
| --- | --- |
| OI-013, OI-022, OI-023 | Verify pinned tooling and worker assets, reproducible application and worker launch, exact test project separation, provider versions and free allocation before affected hosted work. |
| OI-016, OI-019, OI-020 | Verify protected file handling before real asset use, deployed job recovery before queued acceptance, and parser/OCR setup before representative imports. |
| OI-005, OI-025, OI-026 | Record reference setup and fixture versions. Include valid, rejected, unreadable, failed, timed-out and cancelled work. Check actual video/seek and caption behaviour, safe rendering, and applicable keyboard, screen reader and essential visual description evidence. |
| OI-009, OI-011, OI-012 | Require reviewed lessons, manual assessments and professor-supplied course policies for real publication and content-dependent acceptance. Label functional role fixtures. |
| OI-021, OI-027 | Phase 4 owns real generation, the separate two-minute active AI limit within the shared authoring deadline, and successful live integration evidence under the spending controls. |

Record the commit, hostname or project ref, versions, workload, browser, role, data scope and result for each check. Attribute unresolved milestones to [OPEN_ITEMS.md](../../../OPEN_ITEMS.md). Fixture timings, automated accessibility checks and manual reference evidence each support the criteria they actually exercise.
