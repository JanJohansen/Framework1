# 02: The hub checks the rules

**What to build:** the hub allows Use, Change and Administer as the rules of the role say, for messages and for links.

**Blocked by:** 01

- [x] One function decides, with the [order](../../../docs/design/access-control.md#how-the-hub-decides) of the design: the object, then the lowest of types and tags, then the base level
- [x] A rule for a type holds for all its versions
- [x] A call can declare the level that it needs. Without one it is Use, and `forAdministrators` means Administer
- [x] Every call that is for administrators today is gone through, and the result is a table in the design
- [x] Inputs, streams to an input, configuration, user tags and recording are checked too
- [x] A link is checked as its owner, for inputs, calls and streams, and again when a role, or the types or tags of the object, change. No link makes a call that needs Administer
- [x] An owner always has full access to its own objects
- [x] A client that is refused is told which level it needs, and it is tested through the protocol
- [x] `bun run benchmark` is run before and after. Distributing a value is as fast as before
