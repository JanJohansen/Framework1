# 02: Filters and search

**What to build:** A developer narrows a thousand objects down to a few.

**Blocked by:** 01

**Status:** not started

**Design:** [Objects](../spec.md#objects)

- [ ] The left panel has a group for the owner, one for the type, and one for each tag. Values in a group are alternatives, and all groups must fit
- [ ] The number beside a value is how many objects there would be with it, given the other groups and the search. Values that give nothing are hidden, except those already chosen
- [ ] A tag with a different value for nearly every object gets no group. The Explorer knows no names of tags
- [ ] The search looks in name, ID, types, tags and owner. Every word must be found somewhere, and matches in the name come first
- [ ] Filters and search work together, can be cleared with one click, and are empty each time the view is opened
- [ ] The footer says how many of the objects are shown
- [ ] With 3,000 objects, what is typed is shown at once, and the table within a tenth of a second
- [ ] The filters and the search are plain functions with tests of their own
- [ ] It can be used with a keyboard and on a phone
