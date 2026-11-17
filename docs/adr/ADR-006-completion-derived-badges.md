# ADR-006: Derive badges from verified completion

**Status:** Accepted

**Date:** 2026-11-16

## Context

Repeated completion requests and courses appearing in several paths must produce one consistent achievement per student and course.

## Decision

Represent a badge as a read-only projection of the unique verified course-completion record. The learning-records component owns completion; there is no independent badge-award write.

## Alternatives

A separately mutable award table would create another state that could disagree with completion or be duplicated.

## Consequences

Completion identity, version, and date supply the badge's evidence. Atomic completion and uniqueness protect repeated or concurrent requests. Any database view or backend projection must preserve authorised access. Path deletion does not remove the achievement.

## References

[Learning-record ownership](../../ARCHITECTURE.md), [completion and badge records](../DATA_MODEL.md), [completion workflow](../SYSTEM_DESIGN.md).
