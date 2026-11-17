# ADR-009: Use one authoritative AI spending ledger

**Status:** Accepted

**Date:** 2026-11-16

## Context

The total OpenAI allocation covers testing and demonstration together, despite separate application database environments.

## Decision

Keep one authoritative real-spending ledger in eCSkwela. All paid attempts use its released phase ceilings and reservations; routine isolated tests use clearly labelled mocked responses.

## Alternatives

Independent real budgets per environment could grant more spending permission than the shared allocation allows.

## Consequences

Test resets cannot erase real spending. Actual and unresolved charges remain attributable to their calls, and uncertain outcomes retain reservations. Explicit paid retries need new reservations. Current amounts, token bounds, and reconciliation behaviour belong in SYSTEM_DESIGN.md rather than being duplicated here.

## References

[Spending workflow](../SYSTEM_DESIGN.md), [protected budget and call records](../DATA_MODEL.md), [environment targets](../TECH_STACK.md).
