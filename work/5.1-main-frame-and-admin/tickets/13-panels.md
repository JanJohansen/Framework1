# 13: Panels

**What to build:** A view fills a left and a right panel, a toolbar and a part of the footer. The lamps use them to select a room and to hide lamps that are off.

**Blocked by:** 11

**Status:** done

**Design:** [four templates](../../../docs/main-frame.md#four-templates), [the spec](../spec.md#templates)

- [x] `f1.view@1` has all its slots and properties. A panel and its button exist while its slot is filled
- [x] The user can resize and collapse panels, also with a keyboard, and the browser remembers it for each view
- [x] A view can open a panel itself
- [x] On a narrow screen, a panel covers the view, and the toolbar has a line of its own
- [x] The left panel of the lamps selects a room, with the number of lamps that are on
- [x] The toolbar of the lamps can hide those that are off

## Comments

Built 2026-12-23. The part `panels` of the browser test has two made-up plugins, and drags, resizes and collapses their panels with the mouse and the keyboard, on a wide and a narrow screen. The lamps are tried in the part `lamps`.

Settled while building:

- **A slot that is filled with nothing gives no panel**, just as one that is left out. The SDK has got the small function `isFilled` for this, which any template can use.
- **The edge of a panel** is dragged, or moved with the arrow keys. A double click gives the usual size. Enter collapses the panel, and so does dragging the edge nearly to the end. A panel is at least 160 pixels wide, and at most half the window.
- **On a narrow screen, panels are closed when a view is opened**, unless the view itself says otherwise. A panel would otherwise be the first that the user sees. What is done there is not remembered. Opening one panel closes the other.
- **When the view decides** whether a panel is open, only the size of that panel is remembered.
- **The footer** shows the selected room at the right end.

To know in later tickets:

- The selected room and the hidden lamps are forgotten when the view is closed. Only what is in the web address is kept.
