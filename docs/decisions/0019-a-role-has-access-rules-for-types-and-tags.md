# 0019: A role has access rules for types and tags

**Status:** accepted by the project owner, 2027-01-02, with the [design](../design/access-control.md). Not built yet.

## Context

There are only administrators and everybody else. Nothing can be kept from being read, and no single object can be restricted. The Core DB must stay fast.

## Decision

- A client has one role. A role is an object, `role@1`, with a base level and rules for object types, tags and single objects. Administrators define roles.
- A rule gives an access level: none, read, use, change or administer. An object type declares the level that a call needs, and never a role.
- A rule for the object decides first, then the lowest level among the rules for its types and tags, then the base level.
- The hub checks it, for the whole object and not for each port. A link is checked as its owner.

## Considered options

- **Lists of clients on each object.** One check is a little faster, but it costs memory for every object, and every new object needs a list.
- **Fixed roles and a lowest role on an object.** Two clients with the same role could not be told apart.
- **A rule for each port.** Every patch would have to be filtered for each client.

## Consequences

- Distributing a value costs nothing more, since access is checked when somebody subscribes.
- A check takes as long as an object has types and tags, however many objects and rules there are.
- It replaces who may change what in [0007](0007-administrators-change-configuration-and-user-tags.md) and [0011](0011-administrators-decide-what-is-recorded.md) when it is built: that needs the level Change.
- The tag `protected` has no meaning in the code any more. It is an ordinary rule.
