# Spec: dashboards in a format

A dashboard is made for a format, such as 16:10 lying, and looks the same on every screen. The owner's idea, 2026-12-27, who approved the design and the answers below the same day.

[Design](../../docs/design/dashboard-aspect-ratios.md)

## Decisions

By the owner, 2026-12-27:

- **The format matters, and not the resolution.** Tablets, phones and computers each have formats, lying and upright.
- **Texts and buttons are made larger or smaller too,** as in a picture. On a screen that is much smaller than the one a dashboard is made for, below about 60 %, the cards are placed again as before.
- **The width is always filled.** A lower screen scrolls, and a higher one has empty room at the bottom.
- **When a tablet is turned, the same dashboard fills the new width,** so it is smaller upright. Somebody who uses both directions makes a dashboard for each.
- **The editor shows the dashboard in its format,** with one line where the screen ends.

## Out of scope

- A dashboard with one layout for each direction

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A format for each dashboard](tickets/01-a-format-for-each-dashboard.md) | Done |
| [02 Larger and smaller as a whole](tickets/02-larger-and-smaller-as-a-whole.md) | Done |
| [03 The sheet in the editor](tickets/03-the-sheet-in-the-editor.md) | Done |
