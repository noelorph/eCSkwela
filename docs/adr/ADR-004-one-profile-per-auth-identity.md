# ADR-004: Keep one application profile per Auth identity

**Status:** Accepted

**Date:** 2026-11-16

## Context

A person's application role can change while their profile and learning history must remain associated with the same identity.

## Decision

Maintain exactly one application profile per eCSkwela Supabase Auth identity, linked by the Auth user's UUID. Keep application history and current protected access state separate from that profile.

## Alternatives

Creating separate profiles per role would fragment identity and history across role changes.

## Consequences

Uniqueness prevents duplicate profiles, while provisioning must also ensure the profile exists before protected use. Requested roles and editable profile fields cannot grant approved access. Deactivation preserves the required history.

## References

[Identity entities and constraints](../DATA_MODEL.md), [registration and current access](../SYSTEM_DESIGN.md).
