# Spec: saved views of history

What one sees in Browse is saved under a name and found again, so that the same outputs do not have to be chosen each time. The owner asked for it, and chose that it comes before dashboards, 2026-12-26. The design was approved the same day.

[Design](../../docs/design/history.md#saved-views)

## What it does

- What is seen in Browse is saved with a name, in a folder if one wants.
- The left panel has two tabs: one for choosing outputs, and one with the saved views in a tree with folders, as for flows.
- A saved view is opened with a click, or with its address. It can be changed, renamed, moved and removed.

## Decisions

By the owner, 2026-12-26:

- **Saved views belong to History.** Dashboards are something else, in [a step of their own](../10.1-dashboards/spec.md), which can show historic data on a card.
- **Two tabs above the list in the left panel:** one for defining a new view, and one with the saved views.
- **A tree with folders,** as for flows.
- **A view shows either the last hours or days, or a fixed period.** It is chosen when the view is saved, and "the last ..." is the default.

- **The tabs are called "Views" and "Build",** and Views is the first and open from the start, as decided 2026-12-27. They were "Build" and "Saved views" before. Build has the list of outputs, both for a new view and for adding to one that is saved. A button "New view" begins with nothing chosen.
- **Every approved client may save, change and remove views,** since a view changes nothing in the home or in what is recorded.
- **Looking does not change a view.** The page says that what is seen differs from what is saved, and has "Save", "Save as new" and "Go back".

## Out of scope

- Showing a saved view on a dashboard, which is part 10.1
- Views that only one person sees, and rules about who may see which
- Export and import of views. They are in the backup of F1

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A tree that plugins share](tickets/01-a-tree-that-plugins-share.md) | Done |
| [02 Saving and opening a view](tickets/02-saving-and-opening-a-view.md) | Done |
| [03 Changing a view](tickets/03-changing-a-view.md) | Done |
| [04 Folders](tickets/04-folders.md) | Done |
| [05 Check and clean up](tickets/05-check-and-clean-up.md) | Done |
| [06 Views first](tickets/06-views-first.md) | Done |
