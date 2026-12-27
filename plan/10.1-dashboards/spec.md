# Spec: dashboards

Pages that a user puts together from what F1 has, such as lamps, values and graphs. The owner's idea, 2026-12-26, who answered the questions about it and approved the proposal the same day.

[Design](../../docs/design/dashboards.md)

## What it does

- A dashboard is made for a phone, a tablet or a computer, and consists of cards in a grid. It is found in a tree with folders, or with its address.
- A card shows a device with its controls, a single value, a saved view of history, or only a heading.
- An administrator moves, resizes, adds and removes cards after "Edit". Everybody who is approved can look and use the controls.
- On a screen that is too narrow, the cards are laid out again by themselves.
- A dashboard can fill the whole screen, such as on a tablet on the wall.

## Decisions

By the owner, 2026-12-26:

- **Dashboards are a step of their own,** separate from [saved views of history](../8.8-saved-views/spec.md), which came first.
- **A dashboard consists of cards.** One kind of card can show historic data, such as a saved view.
- **The first cards** are a device with its controls, a single value, a saved view of history, and a heading. More kinds come later, such as pictures and cameras.
- **A dashboard is typically made for one kind of screen,** such as a phone, a tablet on the wall or a computer.
- **The cards are laid out again by themselves when the screen is too narrow,** if it can be done, such as when a wide dashboard is opened on a phone.
- **Everyone sees the same dashboards at first.** Later there are to be access rules for them.
- **Only administrators make and change them,** for now.
- **F11 and a button show only what is on the dashboard,** without the menus, the panels, the header and the footer of F1. They leave the browser and its window alone. The button is for tablets.
- **The rest is as the assistant proposed,** and is built without stopping between the tickets: the grid, what the cards show, "Edit" with "Save" and "Cancel", and that one cannot edit on a phone.

## Out of scope

- Access rules for who sees and who changes a dashboard
- Cards that find their objects by themselves, such as all lamps or a room. They are [part 10.2](../10.2-pages-that-fill-themselves/spec.md)
- Cards with pictures and cameras
- Export and import of dashboards. They are in the backup of F1

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A dashboard with a device](tickets/01-a-dashboard-with-a-device.md) | Done |
| [02 Editing](tickets/02-editing.md) | Done |
| [03 Narrow screens](tickets/03-narrow-screens.md) | Done |
| [04 The card for a value](tickets/04-the-card-for-a-value.md) | Done |
| [05 Looks from plugins, and saved views](tickets/05-looks-from-plugins-and-saved-views.md) | Done |
| [06 The tree of dashboards](tickets/06-the-tree-of-dashboards.md) | Done |
| [07 Full screen, and headings](tickets/07-full-screen-and-headings.md) | Done |
| [08 Check and clean up](tickets/08-check-and-clean-up.md) | Done |
| [09 Feedback on the first dashboards](tickets/09-feedback-on-the-first-dashboards.md) | Done |
| [10 Feedback after more use](tickets/10-feedback-after-more-use.md) | Done |
| [11 Choosing what a card shows](tickets/11-what-a-card-shows.md) | Done |
| [12 Page links, and "All plugins"](tickets/12-page-links-and-all-plugins.md) | Done |
| [13 Dashboards on a tablet](tickets/13-dashboards-on-a-tablet.md) | Done |
| [14 The graph and a finger](tickets/14-the-graph-and-a-finger.md) | Done |
| [15 The look of page links](tickets/15-the-look-of-page-links.md) | Done |
