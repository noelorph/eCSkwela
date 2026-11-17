# ADR-005: Preserve immutable published course versions

**Status:** Accepted

**Date:** 2026-11-16

## Context

Students need stable completion obligations, and historical answers and results must retain the content and policies that gave them meaning.

## Decision

Preserve published course and assessment versions. Enrollment pins the applicable published course version; later publication creates another version for new enrollments.

## Alternatives

Editing published content in place would change the interpretation of existing learning records.

## Consequences

Version-scoped references and retained content require additional integrity checks and storage. Availability changes remain separate from content immutability. Previously verified prerequisite completions continue to count across later revisions, and moderation preserves learning history.

## References

[Content versions and retention](../DATA_MODEL.md), [authoring and enrollment flows](../SYSTEM_DESIGN.md).
