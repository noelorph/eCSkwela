---
phase: 03-files-and-processing
plan: "01"
status: complete
---

# Plan 03-01 summary

The owner approved migration `20261122125907_phase_03_files_and_processing.sql` with SHA-256 `1ef7d7dfa91d5ae561ee755c92ae245cfa91ab55b0edba64c41565c479afc812` and the private bucket configuration for isolated `eCSkwela-test` (`hoshihrcjuklyyhacktd`). Supabase CLI 3.2.0 listed that single migration in its dry run and applied it with Vault updates skipped. The resulting 19-entry hosted ledger matches the local ledger.

- Hosted PostgreSQL 17.12 and PGMQ 1.5.1 verified all five protected relations, scoped function and table grants, logged delivery, inaccessible queue schemas and the restrictive file policy. The Storage API confirmed that `private-course-files` is private with a 26,214,400-byte object limit and PDF, DOCX, PPTX, MP4 and WebVTT types. Documents have a 10,485,760-byte application and SQL limit.
- `npm run test:integration -- tests/integration/phase-03-schema.test.ts --maxWorkers=1` passed all three checks on November 22, 2026 against the working tree based on `b8a1c76`, Node 24.22.1, npm 11.19.1, and Auth v2.198.0. The first run's two read-only checks failed because CLI 3.2.0 excludes anonymous blocks in read-only mode. Replacing the assertions with read-only SELECTs resolved both failures without modifying the migration.
- The hosted suite used run-owned Auth accounts, original bytes, a job and a retry. It proved direct Storage, table and queue denial for ordinary callers, owner-only status and review, safe projections, repeat and conflict handling, worker claim, renewal, terminal acknowledgement, correction, confirmation, replay after draft deletion, and refusal after session revocation. The text-course fixture proved an enrollment kept its published version and lesson after a new publication. A disposable PostgreSQL run independently checked a pin present before application of the migration. The hosted test project had no published or pinned rows before application.
- Run-owned fixtures and the temporary test operator were removed. A subsequent hosted read found zero queue deliveries, jobs, source files, private bucket objects, and enrollments. Public types were generated from the same isolated project and passed `npm run typecheck`. The 14 target-guard cases, lint and the production build passed locally.
- Orca's Phase 3 code and UI reviews cleared the revised schema slice. The real two-connection expired-claim and draft-deletion race belongs to the Plan 03-04 recovery matrix. Plan 03-02 owns the authenticated transfer and file reconciliation routes. Video authoring and historical provenance copying remain in Plans 03-05 and 03-06.
