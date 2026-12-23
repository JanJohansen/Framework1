# 14: The path of an object

**What to build:** With an object selected, Architecture shows only who owns it and who uses it. The owner then tries the whole Explorer.

**Blocked by:** 12, 13

**Status:** not started

**Design:** [Architecture](../spec.md#architecture), [testing decisions](../spec.md#testing-decisions)

- [ ] Only the path of the selected object is lit, with the ports, such as `on` and `brightness`, written on the lines
- [ ] The right panel says whether a value is always sent, or only because somebody subscribes
- [ ] If nobody uses the object, the view says so
- [ ] "Show in Architecture" in the panel of an object changes the part and keeps the object
- [ ] An object found with the search stays selected when the part is changed
- [ ] Dots move along the lines, and are still if the device asks for less motion
- [ ] The browser test goes through the complete example in the spec
- [ ] The owner has found an object of their own home, and seen in Architecture which programs use it
- [ ] The owner has tried it on a phone
