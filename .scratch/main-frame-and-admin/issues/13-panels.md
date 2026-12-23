# 13: Panels

**What to build:** A view fills a left and a right panel, a toolbar and a part of the footer. The lamps use them to select a room and to hide lamps that are off.

**Blocked by:** 11

**Status:** ready-for-agent

**Design:** [four templates](../../../docs/main-frame.md#four-templates), [the spec](../spec.md#templates)

- [ ] `f1.view@1` has all its slots and properties. A panel and its button exist while its slot is filled
- [ ] The user can resize and collapse panels, also with a keyboard, and the browser remembers it for each view
- [ ] A view can open a panel itself
- [ ] On a narrow screen, a panel covers the view, and the toolbar has a line of its own
- [ ] The left panel of the lamps selects a room, with the number of lamps that are on
- [ ] The toolbar of the lamps can hide those that are off
