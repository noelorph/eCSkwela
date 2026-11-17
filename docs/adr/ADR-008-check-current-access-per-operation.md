# ADR-008: Check current access on every protected operation

**Status:** Accepted

**Date:** 2026-11-16

## Context

Sign-out, suspension, and removed permissions must affect the next protected operation, including existing sessions and direct data or file requests.

## Decision

Verify the user credential and check current application access and live Auth session validity for every protected user operation. Apply the same boundary across server, database, and private-file access, with administrator MFA where required.

## Alternatives

Relying only on cached role claims or access-token expiry would delay current restrictions.

## Consequences

Live checks add database work and require narrowly privileged internal lookups. File delivery must recheck access on subsequent requests. Permission, revocation, and performance tests are required; these protections are not established by interface gating.

## References

[Access requirements](../REQUIREMENTS.md), [protected records](../DATA_MODEL.md), [session and file interactions](../SYSTEM_DESIGN.md).
