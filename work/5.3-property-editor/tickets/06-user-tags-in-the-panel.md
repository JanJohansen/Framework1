# 06: User tags in the panel

**What to build:** An administrator can add and remove the user's tags of an object in its panel, which is shown apart from the owner's tags.

**Blocked by:** 03

**Status:** not started

**Design:** [User tags](../spec.md#user-tags)

- [ ] The panel shows the owner's tags and the user's tags under separate headings
- [ ] An administrator can add a tag with a value and remove one; others see them without controls
- [ ] A tag is saved as one patch of `userTags`
- [ ] A tag that the owner refuses, if the owner says so in `error`, is shown next to it
