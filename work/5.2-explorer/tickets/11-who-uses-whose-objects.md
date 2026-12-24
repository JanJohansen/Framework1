# 11: Who uses whose objects

**What to build:** Architecture draws a line from each owner to whoever uses its objects.

**Blocked by:** 09

**Status:** Done (phone check open for the owner)

**Design:** [Architecture](../spec.md#architecture), [who uses what](../spec.md#who-uses-what), version D of the prototype

- [x] Programs that only own are on the left, those that only use are on the right, and those that do both are in the middle. F1 is not drawn
- [x] The lines are exactly those that follow from the subscriptions, and become thicker with more objects
- [x] No line runs behind a program. The layout is a plain function, tested with many made-up homes
- [x] Programs without any line are listed apart
- [x] Selecting a program shows it in the right panel. Selecting a line shows the objects behind it, with their ports, and the line is in the web address
- [x] "Show F1 itself" adds F1 as an owner, with clients, plugins, types and queries
- [x] The switch for those that are not connected, and the mark on a plugin that should be running, work as in Programs
- [x] It is drawn in SVG by ourselves, and no dependency is added
- [x] Programs and lines can be reached and selected with a keyboard, and have a name that a screen reader can say
- [ ] On a phone it is scrolled sideways, and the panel covers it

**Notes**

- The layout keeps every owner in the left column, every program that owns and uses in the middle, and every user on the right. A line between neighbouring columns uses one gutter. A line that must pass the middle goes up to a lane above all programs. `plugins/explorer/test/architecture.test.ts` checks this on 40 made-up homes of 25 programs each.
- The "Should be running" mark is shown on a program in the drawing, but a program that has no line is listed under "Without any line" without the mark. That is a gap to decide on in ticket 13 or later.
- Still for the owner, by hand: the drawing and the panel on a phone, and the look of the lines.
