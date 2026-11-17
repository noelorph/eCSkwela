# ADR-007: Store canonical path graphs relationally

**Status:** Accepted

**Date:** 2026-11-16

## Context

Paths require real course references, prerequisite validation, immutable revisions, and one JSON contract shared by diagrams and equivalent lists.

## Decision

Store path nodes and prerequisite edges relationally as the canonical graph. Serialise the same immutable revision into the versioned JSON contract; retain its explanation and evidence metadata with it.

## Alternatives

An independently editable JSON graph alongside relational records would require synchronisation between two sources of truth.

## Consequences

Relational constraints support reference integrity, while shared backend checks still establish prerequisite completeness, order, and acyclicity. Current progress and availability are read separately. Graph-contract changes require explicit version handling.

## References

[Canonical path records](../DATA_MODEL.md), [graph contract and acceptance](../SYSTEM_DESIGN.md).
