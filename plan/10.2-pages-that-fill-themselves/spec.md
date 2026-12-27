# Spec: pages that fill themselves

A dashboard that finds its objects by itself, such as all lamps, or everything in a room. The owner's idea, 2026-12-26. The main lines were agreed 2026-12-27. The owner approved the [design](../../docs/design/self-filling-cards.md) the same day.

## Decisions

Proposed by the assistant and accepted by the owner, 2026-12-27:

- **It is a card on an ordinary dashboard,** and not a new type of page. A dashboard with only that card is a page that fills itself.
- **The card is told what to show by type, by room or by both,** such as the lamps in the kitchen. Single objects can be left out. A new lamp appears by itself.
- **Each object is shown with its name and the controls that are chosen once for the whole card,** such as on and brightness. There can be a heading for each room.
- **The card grows when there are more objects than it has room for,** and pushes the cards below it down. Nothing is hidden.
- **The new design of cards is used here too,** as the owner asked for: the looks from flows, and choosing which parts are shown.

By the owner when the design was approved, 2026-12-27:

- **There is no choice of room on the page.** Somebody who needs a dashboard for a room chooses that room in its groups. It replaces the idea of one dashboard for all rooms.
- **The objects are small cards of the same size,** and not rows in a list.
- **A group can also be filled by where something comes from and by flow.**
- **The cards below a group move down in the editor too.**
- **When a group does not take the whole width, the cards after it are placed again in the order of the layout.**

## Out of scope

- Scripts that decide what is shown. First it is seen what the choices above cannot do

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A group that finds its objects](tickets/01-a-group-that-finds-its-objects.md) | Done |
| [02 The group grows](tickets/02-the-group-grows.md) | Done |
| [03 What each one shows](tickets/03-what-each-one-shows.md) | Done |
| [04 Feedback on the first groups](tickets/04-feedback-on-the-first-groups.md) | Done |
