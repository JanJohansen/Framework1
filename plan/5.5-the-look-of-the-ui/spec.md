# Spec: the look of the UI

F1 gets a UI that is a pleasure to use: more room for what an object has, controls that one understands at once, and one look on every page. It comes before 5.4, since plugins should not make their own object UI on a look that is about to change.

The owner has chosen the layout and the controls, see [the decisions](#decisions). The next step is that the owner looks at the prototype with the changes that were asked for.

[Main frame](../../docs/design/main-frame.md) · [Explorer design](../../docs/design/explorer.md) · [What the reviews left open](ui-review.md)

## What the owner has said, 2026-12-24

- The UI must be much better than now. A UI library may be needed, and plugins may not have to share it.
- The owner's earlier project is the inspiration, and not a finished design: objects in a list at the left, and the selected one on the rest of the page. It has a card for each group of ports with a coloured badge (In, Out, Event, Call) and a count, filters for the groups, and one row for each port with its name, value type, description, control and unit, and small buttons for history and links.
- The filters may take less room, for example at the top, so that the object itself gets more.
- A description may be a small text below the port if the layout has room for it, and otherwise be shown on hover.
- Booleans stay `true` and `false`.
- Where things go is a decision for an expert in UI and UX. The assistant makes a proposal, once with a UI library and once without.

## What the prototypes showed

Tried on 2026-12-24 with made-up objects, at the width of a desktop, a tablet and a phone, in dark and in light.

**Two layouts.** Both have the list at the left with search and small filter buttons above it, and the selected object on the rest of the page.

- **One row for each thing:** what can be set and how it is are in the same row, since the control [already shows how the object is](../../docs/design/explorer.md#the-selected-object). Then come readings, events and calls, in a card each. A lamp with 9 things to set has 13 rows.
- **Inputs and outputs apart,** in a card each, as in the owner's earlier project. The same lamp has 22 rows, and nine names are there twice.

**Two sets of controls,** which look alike, since the look comes from the layout and our own styles:

| | Our own | Reka UI 2.12 |
| --- | --- | --- |
| Weight of the page, compressed | 34 kB | 93 kB |
| Lines that we wrote for the 8 controls | 89 | 129 |
| Choices, colours | Those of the browser. On a phone, those of the phone | In F1's own look, with a colour chooser that can have our own colours |
| Tooltips | The browser's, which come late, and not with the keyboard | Quick, and also with the keyboard |
| Later: menus, dialogs, a list that can be searched | We write them, with keyboard and screen reader | They are there |
| Plugins that are built on their own | Nothing to share | Each brings its own copy, or F1 shares one as it does with Vue |

**Other libraries that were left out:** PrimeVue 5 needs a licence key that is renewed every year, and a separate licence when others develop with it, as plugins do. Nuxt UI is built on Reka UI, and brings Tailwind and about 50 packages.

The assistant proposed one row for each thing, our own controls, and descriptions below the name.

## Decisions

By the owner, 2026-12-24:

- **Inputs on the left and outputs on the right.** Calls are below the inputs, since they are inputs. Events and call-outs are below the outputs. A [node in a flow](../../docs/architecture.md#flows) has the same sides.
- **Streams get a place too,** as inputs and as outputs.
- **Our own controls, and no UI library.** The difference was too small to be worth one.
- **Descriptions on hover,** and neither the value type nor the range beside the name.
- **The value or control is to the right of the name,** at the right edge of the row.
- **Each value has a button for its history,** with a clock.

Not decided:

- Whether each port type has a card of its own, or all inputs are in one card and all outputs in another. The assistant proposes a card for each port type: calls and events are then found at once, also below a long list of values.
- How a colour is chosen. The assistant proposes some ready colours and one field below them: sideways changes the colour, and up mixes in white. Nothing makes it darker, since a lamp has its brightness as an input of its own.

Not built in F1 yet, and only shown in the prototype: history, streams and call-outs. Call-outs need links, which come with the flows.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Prototypes to choose from](tickets/01-prototypes-to-choose-from.md) | Done |
| 02 [The chosen layout, as a prototype](tickets/02-the-chosen-layout.md) | Waits for the owner to try it |
