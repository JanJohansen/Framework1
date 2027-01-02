# 02: The hub checks the rules

**What to build:** the hub allows Use, Change and Administer as the rules of the role say, for messages and for links.

**Blocked by:** 01

- [ ] One function decides, with the [order](../../../docs/design/access-control.md#how-the-hub-decides) of the design: the object, then the lowest of types and tags, then the base level
- [ ] A rule for a type holds for all its versions
- [ ] A call can declare the level that it needs. Without one it is Use, and `forAdministrators` means Administer
- [ ] Every call that is for administrators today is gone through, and the result is a table in the design
- [ ] Inputs, streams to an input, configuration, user tags and recording are checked too
- [ ] A link is checked as its owner, for inputs, calls and streams, and again when a role, or the types or tags of the object, change. No link makes a call that needs Administer
- [ ] An owner always has full access to its own objects
- [ ] A client that is refused is told which level it needs, and it is tested through the protocol
- [ ] `bun run benchmark` is run before and after. Distributing a value is as fast as before
