# 02: Filters and search

**What to build:** A developer narrows a thousand objects down to a few.

**Blocked by:** 01

**Status:** Done, except that the page on a phone has not been tried by the owner yet (see the notes)

**Design:** [Objects](../spec.md#objects)

- [x] The left panel has a group for the owner, one for the type, and one for each tag. Values in a group are alternatives, and all groups must fit
- [x] The number beside a value is how many objects there would be with it, given the other groups and the search. Values that give nothing are hidden, except those already chosen
- [x] A tag with a different value for nearly every object gets no group. The Explorer knows no names of tags
- [x] The search looks in name, ID, types, tags and owner. Every word must be found somewhere, and matches in the name come first
- [x] Filters and search work together, can be cleared with one click, and are empty each time the view is opened
- [x] The footer says how many of the objects are shown
- [x] With 3,000 objects, what is typed is shown at once, and the table within a tenth of a second
- [x] The filters and the search are plain functions with tests of their own
- [ ] It can be used with a keyboard and on a phone. The keyboard is tested (a value is chosen with Space). A phone is not, and is for the owner to try by hand

## Notes

- **Which tags get a group** (not decided in the spec, so this is my choice): a tag gets a group when it has at most 50 different values, and either at most 10 values or at most half as many values as objects that have the tag. So `room` and `floor` get one, and a device ID that is different for every object does not. The rule is in `plugins/explorer/src/ui/filters.ts`, with its tests.
- **A page of 200 rows.** The table draws the first 200 matches, and a button shows the next 200. The footer says how many are shown, as "200 of 3015 objects", which is what the ticket asks for. Drawing thousands on each keystroke took about 1.5 seconds, while 200 take a few tens of milliseconds.
- **Measured in Edge.** With the part `explorer-large` alone, on the development computer, after the list has stopped growing:
  - a search for one object: 21 to 25 ms, from the typing until the table shows it;
  - a search that matches 200 or more: 42 to 74 ms.
  - In the full browser suite, where all parts run at once in their own browsers, the same searches took 300 to 400 ms. The test checks for under 500 ms for that reason.
- **The first load of 3,000 objects is slow: 3 to 13 seconds in Edge**, and that is open. The objects arrive as one message each, and the SDK's query subscription (`packages/sdk/src/queries.ts`) looks at the whole list again for each message, so the work grows with the square of the number of objects. The page is busy for a while after the list is shown, which is why the browser test waits three seconds before it measures a search. The fix belongs in the SDK and is a ticket of its own; it is not in this one.
- **The list is made again at most ten times a second** while objects arrive (`throttle.ts`), so that the page does not sort all of them for each one.
- **Keyboard:** the groups are checkboxes and the search is a search field, so the keyboard works as it does for any page. The browser test presses Space on a checkbox.
