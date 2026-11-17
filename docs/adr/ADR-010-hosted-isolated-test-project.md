# ADR-010: Use an isolated hosted test project

**Status:** Accepted

**Date:** 2026-11-16

## Context

Database verification needs isolation from demonstration data, and the user excluded a local Supabase/Docker stack because of its resource and thermal impact.

## Decision

Use the existing hosted eCSkwela-test project for isolated migration, permission, and integration tests. Keep development and demonstration in eCSkwela, with distinct configuration, credentials, and fixtures.

## Alternatives

A local Docker-backed Supabase stack conflicts with the development-machine constraint. Destructive tests against demonstration data would undermine isolation.

## Consequences

Verification depends on network access, hosted configuration, and available free allocations. Observed provider versions and connectivity require checking before tests. The separate test project does not create another real OpenAI budget.

## References

[Approved environments](../TECH_STACK.md), [migration and fixture rules](../DATA_MODEL.md), [shared spending authority](ADR-009-shared-ai-spending-ledger.md).
