# 15: Popups lie over the page

**What to build:** a popup takes no room from the view, which stays as it is when one comes and goes.

**Blocked by:** none

**From the owner, 2026-12-31:** popups should be overlays and not occupy any space. This replaces [14](14-popups-cover-nothing.md), where the view got smaller instead.

- [x] The view has the same size and place with and without popups, in every corner, and on a phone
- [x] They lie in the chosen corner of the view, below each other, and cover neither the footer with the bell nor the navigation
- [x] What is beside and between them can be clicked
