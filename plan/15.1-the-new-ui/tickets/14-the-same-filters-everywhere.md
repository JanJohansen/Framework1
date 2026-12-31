# 14: The same filters everywhere, and the objects of F1 on request

**What to build:** numbers 2, 3, 6 and 22 of [ticket 11](11-the-pages-as-a-user-sees-them.md).

**Blocked by:** 11

- [x] The same row of chips in the Explorer, in Browse and Recording of History, and beside a dashboard: Room and Type first, the rest behind "More filters"
- [x] A chip that is used is filled, says what is chosen, as "Room: Kitchen", and has a cross
- [x] A filter with only one value to choose is left out
- [x] On a phone, the chips are in one row that is moved sideways
- [x] The list of the Explorer shows what belongs to the home. Below the filters, one can show the objects of F1 itself too, and see how many they are
- [x] A search looks in all of them
- [x] What can be added to a dashboard leaves them out in the same way

**As built:**

- Plugins get it as `FilterChips` of the SDK, see [the look](../../../docs/design/look.md#filters).
- In Browse of History, "Type of value" takes the place of the type, and Recording has "Which", which always says what is listed, such as "Which: Recorded".
- "Clear all" is there when several filters are used. In the Explorer, "Clear the search and the filters" is only there when nothing matches.
- The objects of F1 are [a term of its own](../../../docs/design/core-db.md#system-objects), and a plugin says which types of its own belong to them.
