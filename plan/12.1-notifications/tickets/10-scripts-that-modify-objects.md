# 10: Scripts that modify objects

Feedback from the owner, 2026-12-28.

**What to build:** an administrator can allow a script to modify objects, as in the [design](../../../docs/design/script-api.md#modifying).

**Blocked by:** [07](07-the-api-of-scripts-is-that-of-f1.md), and that the owner approves how it is allowed

- [ ] `f1.patch` and `f1.call` work as in the SDK in a script that is allowed to modify objects, and are otherwise an error that says so
- [ ] Only an administrator gives the permission, and not an agent
- [ ] The calls that modify go through one place, which checks the permission
- [ ] `f1.announce` has a design of its own
