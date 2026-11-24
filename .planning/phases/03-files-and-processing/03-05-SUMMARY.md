---
phase: 03-files-and-processing
plan: "05"
status: complete
---

# Plan 03-05 summary

An owning professor can choose the Video format, upload and preview saved private MP4 and WebVTT files, write a descriptive transcript, and explicitly review and publish the version with its manual assessment. Ordinary media reads are continuously authorised against the requested lesson and the learner's exact enrolment/version, or the owning professor's draft preview. Each read takes the current role and session into account.

- The exact migration `20261122141255_phase_03_private_video.sql` with SHA-256 `0f9d4fe050f8049163de08ce996887b4c666f8f76257d07d19768b320fa87e87` was approved and applied to isolated `eCSkwela-test` (`hoshihrcjuklyyhacktd`). The local and remote ledgers matched across all 20 entries. The bucket remained private. The live catalog showed both validated source-file checks, authenticated-only execution of `authorized_lesson_media` and service-only execution of `finalize_lesson_media`. Database types were regenerated from the target. Before application, the independent unchanged-file rehearsal verified existing PDF operations and preservation of a prior published text enrolment.
- The hosted `tests/integration/private-files.test.ts` suite passed both cases in the combined run with `--maxWorkers=1`. It covered exact video caps, byte-for-byte HTTP 200 and 206, invalid-range 416, opaque object identities and cross-owner, direct Storage, wrong enrolment/version, archived, unpublished and revoked-session rules. It retained previous-version media and removed the run-owned fixtures.
- Offline Chromium exercised the two synthetic four-second H.264/AAC files, native cue loading, seeking, independent caption and media failures, and the focused recovery controls. The caption retry fix observes native track errors before and after hydration, keeps playback position for caption-only changes, and returns keyboard focus to the player.
- Hosted `tests/e2e/private-video.spec.ts` passed with Playwright 1.65.0 and Chromium on the Webpack production build after the provenance migration. The first attempt's five-second assertion expired during the two uploads and the subsequent draft save. The rerun waited for the saved state and verified professor preview, publication with a reviewed manual assessment, enrolled play, seek, captions and transcript, both retry controls, safe transcript markup and link rendering, distinct older and newer version pins, and ordered text study. The companion Phase 2 course-authoring browser case also passed. Reference browser, screen-reader, transcript equivalence and instructional-media acceptance remain open under OI-005, OI-026 and OI-029.
