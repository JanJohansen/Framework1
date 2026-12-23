# 15: Lamps from every view

**What to build:** Whichever view is open, the footer says how many lamps are on, and an icon in the top bar lists them with a switch each.

**Blocked by:** 12

**Status:** done

**Design:** [four templates](../../../docs/main-frame.md#four-templates), [the lamps plugin](../spec.md#the-lamps-plugin)

- [x] `f1.status@1` and `f1.tool@1` are defined, and any plugin can fill them
- [x] The small window of a tool can be closed by its content, with Escape and by a click outside it
- [x] The status of the lamps is how many are on
- [x] The tool of the lamps lists those that are on, with a switch each

## Comments

Built 2026-12-23. The part `always` of the browser test has a made-up plugin that has only a status and a tool, and one whose status and tool fail.

Settled while building:

- **They are sorted by the title of the plugin**, as the navigation is. The choice of colours is always the last icon.
- **A status or a tool that fails** shows a `!` in its place, and the reason when the user points at it or opens it. The rest of the page goes on.
- **A status that is filled with nothing takes no room.** The lamps do this when there are no lamps at all.
- **The list shows a lamp only while it is on**, so one that is turned off there disappears from it when it has reported so. What went wrong is shown in the list.
- **A lamp that is offline counts as it last was**, as it does in the view.
