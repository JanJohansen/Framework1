# 15: Lamps from every view

**What to build:** Whichever view is open, the footer says how many lamps are on, and an icon in the top bar lists them with a switch each.

**Blocked by:** 12

**Status:** ready-for-agent

**Design:** [four templates](../../../docs/main-frame.md#four-templates), [the lamps plugin](../spec.md#the-lamps-plugin)

- [ ] `f1.status@1` and `f1.tool@1` are defined, and any plugin can fill them
- [ ] The small window of a tool can be closed by its content, with Escape and by a click outside it
- [ ] The status of the lamps is how many are on
- [ ] The tool of the lamps lists those that are on, with a switch each
