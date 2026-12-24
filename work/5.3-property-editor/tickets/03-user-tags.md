# 03: User tags

**What to build:** An administrator can tag any object with tags of the user, which are kept apart from the tags of the owner.

**Blocked by:** none

**Status:** done in the Core DB and the hub. The two Explorer checks moved to [ticket 06](06-user-tags-in-the-panel.md), which shows user tags in the Explorer.

**Design:** [User tags](../spec.md#user-tags), [ADR 0007](../../../docs/adr/0007-administrators-change-configuration-and-user-tags.md)

- [x] `userTags` of an object is stored by the Core DB, with the same form as `tags`, and kept when the owner announces again
- [x] Only an administrator changes it; any other client, the owner included, gets `not-allowed`
- [x] The owner's `tags` cannot be changed by a user, and the user's tags do not replace them
- [x] Both kinds of tags are in the object (the Explorer part moved to ticket 06)
- [ ] The Core DB finds objects by user tags, with `userTags.<name>` in a query. The Explorer's filter and search are in ticket 06
