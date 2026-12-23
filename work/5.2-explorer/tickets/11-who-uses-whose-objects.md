# 11: Who uses whose objects

**What to build:** Architecture draws a line from each owner to whoever uses its objects.

**Blocked by:** 09

**Status:** not started

**Design:** [Architecture](../spec.md#architecture), [who uses what](../spec.md#who-uses-what), version D of the prototype

- [ ] Programs that only own are on the left, those that only use are on the right, and those that do both are in the middle. F1 is not drawn
- [ ] The lines are exactly those that follow from the subscriptions, and become thicker with more objects
- [ ] No line runs behind a program. The layout is a plain function, tested with many made-up homes
- [ ] Programs without any line are listed apart
- [ ] Selecting a program shows it in the right panel. Selecting a line shows the objects behind it, with their ports, and the line is in the web address
- [ ] "Show F1 itself" adds F1 as an owner, with clients, plugins, types and queries
- [ ] The switch for those that are not connected, and the mark on a plugin that should be running, work as in Programs
- [ ] It is drawn in SVG by ourselves, and no dependency is added
- [ ] Programs and lines can be reached and selected with a keyboard, and have a name that a screen reader can say
- [ ] On a phone it is scrolled sideways, and the panel covers it
