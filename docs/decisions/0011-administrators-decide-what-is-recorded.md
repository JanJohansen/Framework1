# 0011: Administrators decide what is recorded

**Status:** accepted by the project owner, 2026-12-24. Replaced 2027-01-02 by [0019](0019-a-role-has-access-rules-for-types-and-tags.md): it needs the access level Change

## Context

A plugin suggests what is recorded of its objects. Somebody must be able to choose otherwise, and to delete what has been recorded. Deleting cannot be undone, and recording more can fill the disk.

## Decision

- Only an administrator can change the `recording` of an object, and run the call that deletes history. The hub refuses any other client with `not-allowed`, as for the `config` and the `userTags` in [ADR 0007](0007-administrators-change-configuration-and-user-tags.md).
- Every approved client can read history, as it can read configuration.

## Consequences

- History cannot be used for something that only some people may know. It needs the same answer as who may do what, which is not decided yet.
