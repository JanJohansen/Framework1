# Spec: the look of the UI

F1 gets a UI that is a pleasure to use: more room for what an object has, controls that one understands at once, and one look on every page. It comes before 5.4, since plugins should not make their own object UI on a look that is about to change.

The owner has chosen the layout and the controls, see [the decisions](#decisions). The owner agreed to the plan for building it on 2026-12-24.

[Main frame](../../docs/design/main-frame.md) · [Explorer design](../../docs/design/explorer.md)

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
- **Each value has a button for its history,** with a clock. It waits until F1 can record history, since it would have nothing to show.
- **Each port type has a card of its own.** Calls and events are then found at once, also below a long list of values.
- **A colour is chosen without its brightness:** some ready colours, and one field where sideways changes the colour and up mixes in white. An object is expected to have its brightness as an input of its own. One that has a colour and no brightness, as the doorbell in the prototype, cannot be made darker, which is accepted for now.

- **Events and on-demand values are followed by themselves** while their object is open, so there are no Follow buttons. Debug ports are followed only while their part is open.
- **The table goes away.** The objects are a list at the left, and what the table had in its other columns is at the top of the selected object. One can still search and filter by it.
- **Programs and Architecture stay as they are,** with the selected object in the right panel.
- **History is the next part,** before plugins get their own object UI.

## What the owner said after trying it, 2026-12-24

The owner approved 4.3, 4.4, 5.2 and 5.3, and had these points. They are kept together here, although some are about the Home Assistant plugin or the core, since they came from trying the new look.

- It is good that the lamps have their transition times.
- The help text of many settings is generic, "Changes what it is set to". Names and texts should make sense for a home and its devices. Ticket 09.
- The output "Firmware" should perhaps be "Update available". Ticket 09.
- A search word in "double quotes" should match precisely. Ticket 10.
- The filter for the type should have dimmable lamp, switchable and the other types of F1, and not "home-assistant.device". Ticket 12.
- "Integration" at the top of an object may be right for a lamp, but the Explorer is for everything in F1. Ticket 11.
- The filter "Device id" is far too specific. Ticket 11.
- There is still a strange page for the Lamps plugin. Ticket 08.

## What the owner answered before the rest was built, 2026-12-24

The owner answered these at once, so that the assistant could build tickets 08 to 13, [5.6](../5.6-history/spec.md) and [5.4](../5.4-object-ui-from-plugins/spec.md) alone. The designs are therefore built before the owner has seen them, and the owner judges the result.

- **The main light or switch of a device gives its ports the names of the shared types,** as ticket 12 suggested. 35 devices in the owner's home have exactly one light and 19 exactly one switch.
- **Other devices get types too,** without ports, such as `sensor@1`. Which ones is up to the assistant.
- **A button press is an event** that says how the button was pressed. Where Home Assistant also tells whether the button is held down right now, both are kept. The owner's red button in the office is an example.
- **The names in ticket 09** are as suggested, and the filter for types shows names that can be read, such as "Dimmable light".

## Out of scope

- History, streams and call-outs, which the prototype shows and F1 does not have. Streams and call-outs get their cards when they are built, and call-outs need links, which come with the flows.
- Sharing the controls with other plugins. That is a public interface, which is designed with 5.4.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Prototypes to choose from](tickets/01-prototypes-to-choose-from.md) | Done |
| 02 [The chosen layout, as a prototype](tickets/02-the-chosen-layout.md) | Done |
| 03 [The look and our own controls](tickets/03-the-look-and-our-own-controls.md) | Done |
| 04 [The object gets the room](tickets/04-the-object-gets-the-room.md) | Done |
| 05 [A card for each port type](tickets/05-a-card-for-each-port-type.md) | Done |
| 06 [The rest of the object](tickets/06-the-rest-of-the-object.md) | Done |
| 07 [Check and clean up](tickets/07-check-and-clean-up.md) | Done |
| 08 [A plugin that is gone leaves nothing behind](tickets/08-a-plugin-that-is-gone.md) | Not started |
| 09 [Names and texts that help](tickets/09-names-and-texts-that-help.md) | Not started |
| 10 [An exact search](tickets/10-an-exact-search.md) | Not started |
| 11 [Only what people look for](tickets/11-only-what-people-look-for.md) | Not started |
| 12 [Types that say what a device is](tickets/12-types-that-say-what-a-device-is.md) | Not started |
| 13 [Buttons are events](tickets/13-buttons-are-events.md) | Not started |
