# Locked decisions

Mode: new. All ten ADRs remain Accepted. Approval is not implementation or acceptance evidence.

## ADR-001: Use a Next.js modular monolith

- source: docs/adr/ADR-001-nextjs-modular-monolith.md#decision
- status: locked
- decision:

DATA_1f22e687_START
~~~text
Use Next.js for the presentation and a modular TypeScript backend in one application. Business components retain explicit rule ownership; the separate processing worker is covered by ADR-002.
~~~
DATA_1f22e687_END
- scope: Use a Next.js modular monolith

## ADR-002: Run processing in a separate queued worker

- source: docs/adr/ADR-002-separate-queued-worker.md#decision
- status: locked
- decision:

DATA_54717d40_START
~~~text
Run a separate Node.js/TypeScript worker from the same repository, using persisted application jobs and Supabase Queues. The worker imports shared backend rules and separates recommendation scheduling from CPU-heavy authoring.
~~~
DATA_54717d40_END
- scope: Run processing in a separate queued worker

## ADR-003: Use Supabase as the managed data platform

- source: docs/adr/ADR-003-supabase-managed-platform.md#decision
- status: locked
- decision:

DATA_a2ea17c6_START
~~~text
Use Supabase Postgres, Auth, private Storage, and Queues as the managed data platform. Application approval and business permissions remain application responsibilities.
~~~
DATA_a2ea17c6_END
- scope: Use Supabase as the managed data platform

## ADR-004: Keep one application profile per Auth identity

- source: docs/adr/ADR-004-one-profile-per-auth-identity.md#decision
- status: locked
- decision:

DATA_3dc9d9a8_START
~~~text
Maintain exactly one application profile per eCSkwela Supabase Auth identity, linked by the Auth user's UUID. Keep application history and current protected access state separate from that profile.
~~~
DATA_3dc9d9a8_END
- scope: Keep one application profile per Auth identity

## ADR-005: Preserve immutable published course versions

- source: docs/adr/ADR-005-immutable-published-course-versions.md#decision
- status: locked
- decision:

DATA_a0781b5d_START
~~~text
Preserve published course and assessment versions. Enrollment pins the applicable published course version; later publication creates another version for new enrollments.
~~~
DATA_a0781b5d_END
- scope: Preserve immutable published course versions

## ADR-006: Derive badges from verified completion

- source: docs/adr/ADR-006-completion-derived-badges.md#decision
- status: locked
- decision:

DATA_266f6eb4_START
~~~text
Represent a badge as a read-only projection of the unique verified course-completion record. The learning-records component owns completion; there is no independent badge-award write.
~~~
DATA_266f6eb4_END
- scope: Derive badges from verified completion

## ADR-007: Store canonical path graphs relationally

- source: docs/adr/ADR-007-canonical-relational-path-graphs.md#decision
- status: locked
- decision:

DATA_d35ced37_START
~~~text
Store path nodes and prerequisite edges relationally as the canonical graph. Serialise the same immutable revision into the versioned JSON contract; retain its explanation and evidence metadata with it.
~~~
DATA_d35ced37_END
- scope: Store canonical path graphs relationally

## ADR-008: Check current access on every protected operation

- source: docs/adr/ADR-008-check-current-access-per-operation.md#decision
- status: locked
- decision:

DATA_ce8a39a7_START
~~~text
Verify the user credential and check current application access and live Auth session validity for every protected user operation. Apply the same boundary across server, database, and private-file access, with administrator MFA where required.
~~~
DATA_ce8a39a7_END
- scope: Check current access on every protected operation

## ADR-009: Use one authoritative AI spending ledger

- source: docs/adr/ADR-009-shared-ai-spending-ledger.md#decision
- status: locked
- decision:

DATA_71fbb37f_START
~~~text
Keep one authoritative real-spending ledger in eCSkwela. All paid attempts use its released phase ceilings and reservations; routine isolated tests use clearly labelled mocked responses.
~~~
DATA_71fbb37f_END
- scope: Use one authoritative AI spending ledger

## ADR-010: Use an isolated hosted test project

- source: docs/adr/ADR-010-hosted-isolated-test-project.md#decision
- status: locked
- decision:

DATA_d5192ff4_START
~~~text
Use the existing hosted eCSkwela-test project for isolated migration, permission, and integration tests. Keep development and demonstration in eCSkwela, with distinct configuration, credentials, and fixtures.
~~~
DATA_d5192ff4_END
- scope: Use an isolated hosted test project
