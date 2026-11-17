# ADR-001: Use a Next.js modular monolith

**Status:** Accepted

**Date:** 2026-11-16

## Context

The prototype already uses Next.js and needs protected application workflows alongside the student, professor, and administrator interface.

## Decision

Use Next.js for the presentation and a modular TypeScript backend in one application. Business components retain explicit rule ownership; the separate processing worker is covered by ADR-002.

## Alternatives

A separate Python backend was considered. It would add another runtime and service interface to the prototype.

## Consequences

The application and worker can reuse TypeScript validation and business rules. Server-only boundaries and the installed Next.js guides remain essential. Framework and dependency compatibility still require verification.

## References

[Architecture](../../ARCHITECTURE.md), [technology stack](../TECH_STACK.md), [queued worker](ADR-002-separate-queued-worker.md).
