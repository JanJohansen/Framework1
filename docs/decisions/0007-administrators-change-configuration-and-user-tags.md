# 0007: Administrators change configuration and user tags

**Status:** accepted, 2026-12-24. Replaced 2027-01-02 by [0019](0019-a-role-has-access-rules-for-types-and-tags.md): it needs the access level Change

## Context

The property editor lets a user change an object in the Explorer. The configuration of an object and the tags that a user adds are changes that other programs may rely on. Anyone who can connect could change them if the hub accepted any client.

## Decision

- Only an administrator can change the `config` and the `userTags` of an object. The hub refuses any other client with `not-allowed`.
- User tags are stored apart from the owner's `tags`. The owner's tags cannot be changed by a user, and the user's tags do not replace them.
- Inputs and calls stay open to every approved client, as before, since they are what the object does, not how it is set up.

## Consequences

- An approved device cannot change the configuration of a lamp, even if it can switch it.
- The rule is one place in the hub, and is tested with administrators and approved clients.
- A later rule, such as a role between administrator and device, would change that one place.
