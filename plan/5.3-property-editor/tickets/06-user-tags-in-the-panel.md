# 06: User tags in the panel

**What to build:** An administrator can add and remove the user's tags of an object in its panel, which is shown apart from the owner's tags.

**Blocked by:** 03

**As built:** Except the owner-refusal bullet, which does not apply: the owner never receives user tags, so nothing refuses them.

**Design:** [User tags](../spec.md#user-tags)

- [x] The panel shows the owner's tags and the user's tags under separate headings
- [x] An administrator can add a tag with a value and remove one; others see them without controls
- [x] A tag is saved as one patch of `userTags`
- [x] A tag that the owner refuses, if the owner says so in `error`, is shown next to it. **As built:** does not apply, since user tags are never sent to the owner
- [x] The Explorer's filter and search find objects by user tags too, shown apart from the owner's tags (moved from ticket 03)
- [x] The Explorer can tell the owner's tags and the user's tags apart in the object
