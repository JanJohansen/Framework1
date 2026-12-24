# 03: User tags

**What to build:** An administrator can tag any object with tags of the user, which are kept apart from the tags of the owner.

**Blocked by:** none

**Status:** not started

**Design:** [User tags](../spec.md#user-tags), [ADR 0007](../../../docs/adr/0007-administrators-change-configuration-and-user-tags.md)

- [ ] `userTags` of an object is stored by the Core DB, with the same form as `tags`
- [ ] Only an administrator changes it; any other client gets `not-allowed`
- [ ] The owner's `tags` cannot be changed by a user, and the user's tags do not replace them
- [ ] Both kinds of tags are in the object, and the Explorer can tell them apart
- [ ] The filter and the search of the Explorer find objects by user tags too
