# Spec: pages that fill themselves

A dashboard that finds its objects by itself, such as all lamps, or everything in a room. The owner's idea, 2026-12-26. The main lines were agreed 2026-12-27. The [design](../../docs/design/self-filling-cards.md) is proposed, and the owner approves it before anything is built. The tickets come after that.

## Decisions

Proposed by the assistant and accepted by the owner, 2026-12-27:

- **It is a card on an ordinary dashboard,** and not a new kind of page. A dashboard with only that card is a page that fills itself.
- **The card is told what to show by kind, by room or by both,** such as the lamps in the kitchen. Single objects can be left out. A new lamp appears by itself.
- **Each object is shown with its name and the controls that are chosen once for the whole card,** such as on and brightness. There can be a heading for each room.
- **The card grows when there are more objects than it has room for,** and pushes the cards below it down. Nothing is hidden.
- **One dashboard can serve all rooms, with the room chosen at the top.** The room is in the address, so that a tablet in the kitchen can always open the kitchen.
- **The new design of cards is used here too,** as the owner asked for: the looks from flows, and choosing which parts are shown.

## Out of scope

- Scripts that decide what is shown. First it is seen what the choices above cannot do
