# 02: Calls, configuration and links follow the role

**What to build:** the hub lets a developer do what the [design](../../../docs/design/roles.md#three-roles) says, and nothing else.

**Blocked by:** 01

- [ ] A call can declare that it needs a developer or an administrator. `forAdministrators` still means an administrator
- [ ] Every call that is for administrators today is gone through, and the result is a table in the design
- [ ] A developer can set user tags, configuration of objects and what is recorded, but not the configuration of plugins
- [ ] A link to a call with a role is allowed when whoever creates the link has that role. Deploying a flow counts as creating its links
- [ ] A guest that creates such a link by itself, or makes the call, is refused, and it is tested through the protocol
