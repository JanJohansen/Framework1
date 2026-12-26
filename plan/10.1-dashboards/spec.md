# Spec: dashboards

Pages that a user puts together from what F1 has, such as lamps, values and graphs. The owner's idea, 2026-12-26. What the owner has decided is below. The rest is [proposed](#proposed), and nothing is built before the owner has answered the [questions](../questions.md#dashboards).

## Decisions

By the owner, 2026-12-26:

- **Dashboards are a step of their own,** separate from [saved views of history](../8.8-saved-views/spec.md), which come first.
- **A dashboard consists of cards.** One kind of card can show historic data, such as a saved view.
- **The first cards** are a device with its controls, a single value, and a saved view of history. Pictures, cameras and the like come later.
- **A dashboard is typically made for one kind of screen,** such as a phone, a tablet on the wall or a computer.
- **The cards are laid out again by themselves when the screen is too narrow,** if it can be done, such as when a wide dashboard is opened on a phone.
- **Everyone sees the same dashboards at first.** Later there are to be access rules for them.

## Proposed

By the assistant, 2026-12-26. Each point follows the suggested answer to a question, and changes with the answer.

- **Dashboards are a plugin of their own,** `dashboard`, with a small SDK. Each dashboard is a persistent object, so it is in the backup, and they are organised in the tree of folders that flows and saved views use.
- **A dashboard has a grid,** whose number of columns follows from the screen that it is made for: 4 for a phone, 8 for a tablet and 12 for a computer. The columns fill the width, and the rows have a fixed height. Cards are moved and resized in whole steps, never overlap, and push others down.
- **On a screen that is too narrow,** the cards are placed again in the order that they are read, in as many columns as there is room for, and below each other on a phone. What is saved does not change.
- **There are two kinds of card at the bottom of it: an object and a value.** An object without a look of its own shows its name and the ports that the user has chosen, with their controls. A plugin can give its type a look, as for a node in a flow. The History plugin does so for a saved view, so the dashboard plugin knows nothing about history views.
- **Changes are made after "Edit",** and are kept with "Save" or dropped with "Cancel". Until then, others see the dashboard as it was.
- **The address** has the dashboard, and whether it is shown without the frame of F1.
- **No new dependency.** Dragging and the grid are written for F1.

### Proposed tickets

1. A dashboard with the card for an object: made, opened, and used to control a lamp
2. Editing: moving, resizing, choosing ports, and saving or cancelling
3. Narrow screens
4. The card for a value
5. Looks from plugins, and the card for a saved view
6. Folders, renaming, copying and removing
7. Full screen, and the heading card
8. Check and clean up
