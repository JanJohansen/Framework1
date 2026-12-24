# Spec: the look of the UI

F1 gets a UI that is a pleasure to use: more room for what an object has, controls that one understands at once, and one look on every page. It comes before 5.4, since plugins should not make their own object UI on a look that is about to change.

The design is not agreed yet. The next step is that the owner chooses between prototypes.

[Main frame](../../docs/design/main-frame.md) · [Explorer design](../../docs/design/explorer.md) · [What the reviews left open](ui-review.md)

## What the owner has said, 2026-12-24

- The UI must be much better than now. A UI library may be needed, and plugins may not have to share it.
- The owner's earlier project is the inspiration, and not a finished design: objects in a list at the left, and the selected one on the rest of the page. It has a card for each group of ports with a coloured badge (In, Out, Event, Call) and a count, filters for the groups, and one row for each port with its name, value type, description, control and unit, and small buttons for history and links.
- The filters may take less room, for example at the top, so that the object itself gets more.
- A description may be a small text below the port if the layout has room for it, and otherwise be shown on hover.
- Booleans stay `true` and `false`.
- Where things go is a decision for an expert in UI and UX. The assistant makes a proposal, once with a UI library and once without.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Prototypes to choose from](tickets/01-prototypes-to-choose-from.md) | Not started |
