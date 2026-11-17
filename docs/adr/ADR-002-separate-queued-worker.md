# ADR-002: Run processing in a separate queued worker

**Status:** Accepted

**Date:** 2026-11-16

## Context

Document conversion, OCR, and AI generation must preserve drafts and expose recoverable progress independently of the requesting page.

## Decision

Run a separate Node.js/TypeScript worker from the same repository, using persisted application jobs and Supabase Queues. The worker imports shared backend rules and separates recommendation scheduling from CPU-heavy authoring.

## Alternatives

Running all processing inside web requests would tie lengthy work to request lifetimes. Additional specialised services would expand the prototype's operating requirements.

## Consequences

The worker must run for queued processing to progress. Claims, deadlines, durable results, and bounded recovery are required. Queue delivery alone does not establish exactly-once external billing.

## References

[Architecture](../../ARCHITECTURE.md), [processing and recovery](../SYSTEM_DESIGN.md), [job records](../DATA_MODEL.md).
