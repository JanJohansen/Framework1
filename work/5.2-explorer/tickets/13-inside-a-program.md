# 13: Inside a program

**What to build:** A developer opens a program, and follows a single lamp in it.

**Blocked by:** 11

**Status:** not started

**Design:** [Architecture](../spec.md#architecture), [who uses what](../spec.md#who-uses-what)

- [ ] Programs are closed at first. An open one lists what is inside that somebody uses now, and says how many others there are
- [ ] An object is inside another if a tag of it holds the ID of that object and both have the same owner. If this leads in a circle, each object in it stands alone
- [ ] "Show what is inside" opens all programs, and "Close all" closes them
- [ ] Selecting something inside, such as a lamp, lights up its lines to the program that uses it, and shows it in the right panel
- [ ] The user's end of a line is at the program. It is prepared for ending at a part when links exist, and says nothing that F1 does not know
- [ ] No line runs behind a program when some are open
- [ ] What is inside can be reached and selected with a keyboard
