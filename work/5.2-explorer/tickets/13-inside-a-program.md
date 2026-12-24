# 13: Inside a program

**What to build:** A developer opens a program, and follows a single lamp in it.

**Blocked by:** 11

**Status:** Done

**Design:** [Architecture](../spec.md#architecture), [who uses what](../spec.md#who-uses-what)

- [x] Programs are closed at first. An open one lists what is inside that somebody uses now, and says how many others there are
- [x] An object is inside another if a tag of it holds the ID of that object and both have the same owner. If this leads in a circle, each object in it stands alone
- [x] "Show what is inside" opens all programs, and "Close all" closes them
- [x] Selecting something inside, such as a lamp, lights up its lines to the program that uses it, and shows it in the right panel
- [x] The user's end of a line is at the program. It is prepared for ending at a part when links exist, and says nothing that F1 does not know
- [x] No line runs behind a program when some are open
- [x] What is inside can be reached and selected with a keyboard

**Notes**

- Containment is in `plugins/explorer/src/ui/inside.ts`: a holder is the first object of the same owner with the child's ID in one of its tag lists. The items of an open program are the objects in use, with their holders, so a device that nobody uses is still shown above the entity in use.
- The line to a program ends at the program, as the spec says. Nothing in the line says more than F1 knows, since F1 knows which client subscribes.
- The keyboard is covered by the markup (buttons with names, Enter and Space); the browser test selects an item by a click only.
