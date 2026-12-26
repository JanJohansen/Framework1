# Spec: saved views of history

What one sees in Browse is saved under a name and found again, so that the same outputs do not have to be chosen each time. The owner asked for it, and chose that it comes before dashboards, 2026-12-26.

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

What is proposed and not yet confirmed is in the [questions](../questions.md#to-decide).

## Out of scope

- Showing a saved view on a dashboard, which is part 10.1
- Views that only one person sees, and rules about who may see which
- Export and import of views. They are in the backup of F1

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A tree that plugins share](tickets/01-a-tree-that-plugins-share.md) | Not started |
| [02 Saving and opening a view](tickets/02-saving-and-opening-a-view.md) | Not started |
| [03 Changing a view](tickets/03-changing-a-view.md) | Not started |
| [04 Folders](tickets/04-folders.md) | Not started |
| [05 Check and clean up](tickets/05-check-and-clean-up.md) | Not started |
