# ADR-003: Use Supabase as the managed data platform

**Status:** Accepted

**Date:** 2026-11-16

## Context

The prototype needs relational records, managed identities, private uploaded files, and persisted job delivery within its agreed operating constraints.

## Decision

Use Supabase Postgres, Auth, private Storage, and Queues as the managed data platform. Application approval and business permissions remain application responsibilities.

## Alternatives

Separate providers for these capabilities would introduce additional integrations and operating configuration.

## Consequences

Application records can reference managed Auth identities and use Postgres integrity and transaction support. Grants, RLS, private-file rules, credentials, migrations, and provider configuration still require deliberate implementation. The platform selection does not prove that current resources fit free allocations.

## References

[Selected technologies and environments](../TECH_STACK.md), [systems of record](../DATA_MODEL.md), [access boundaries](../SYSTEM_DESIGN.md).
