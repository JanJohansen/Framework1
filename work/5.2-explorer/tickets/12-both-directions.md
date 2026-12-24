# 12: Both directions

**What to build:** Architecture also shows who asks whom for something.

**Blocked by:** 11

**Status:** Done

**Design:** [Architecture](../spec.md#architecture)

- [x] A green line goes from whoever has set an input or made a call to the owner of the object
- [x] It lights up when something has just been asked for
- [x] What was asked for before the view was opened is there too
- [x] A checkbox hides the green lines
- [x] A program that only asks for something is placed as a user, and is not listed among those without lines
- [x] Selecting a green line shows the inputs and calls behind it, and when each was last used
- [x] Green lines do not run behind a program either

**Notes**

- A green line is lit for three seconds after its latest ask (`litWindowMs` in `architecture.ts`). The drawing ticks once a second only while it is shown.
- Asks come from `_requests`, which F1 remembers, so what was asked before the view was opened is there. The browser test asks before it opens the view.
