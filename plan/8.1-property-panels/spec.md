# Spec: the property panels

The object in the Explorer and the panel of the flow editor get a clear order: tabs, tables with headings, and sections that can be told apart. The owner chose the direction 2026-12-26, version B of the first prototype. The rest was approved the same day, after the prototype `property-tabs.html`.

[The Explorer](../../docs/design/explorer.md#the-selected-object) · [Flow design](../../docs/design/flows.md#the-flow-editor) · [Object UI design](../../docs/design/object-ui.md) · Prototypes on the branch `prototype/property-panels`, in `plugins/explorer/prototype`: `property-panels.html` was the first, and `property-tabs.html` is version B after the feedback

## What it does

- An object is divided into tabs, and its ports are one table with a heading for each column.
- The panel of a node has the same table, a tab for what the node shows, and a name that is changed in the headline.
- A button, a field and a heading can be told apart at a glance, everywhere in F1.

## Decisions

By the owner, 2026-12-26:

- **Tabs,** both in the Explorer and in the panel.
- **Tables have headings.** In the Explorer, what was "Set to" and "Is" in the prototype is called "Inputs" and "Outputs". Inputs are to the left, as on a node.
- **An input and an output with the same name share a row.** They stay two ports. Any other port has a row of its own, such as Identify, which is only an input, and Signal strength, which is only an output.
- **The tab "Node" is a table too,** with a checkbox to the left that shows the input on the node, and one to the right that shows the output.
- **The name of a node is changed in the headline,** with a small pencil to the right of it. The field for the name goes away.
- **The heading "Properties" above the panel goes away,** since it is obvious.
- **A plugin can say that a port is a setting or a measurement,** and these have headings of their own.
- **Sections are cards with a filled heading,** version A of `property-tabs.html`.
- **The new buttons, fields and headings are for all of F1.**
- **"Last day" is a column in the Explorer only,** and the owner wants to see whether there is room for it there. In the panel, a click on the value opens the history.
- **The tabs of an object** are Control, Configuration (with recording), Links (with subscribers) and About (facts and user tags), and Debug when it has debug ports. Those of a device in a flow are Control, Node and About, which has the rest. Those of a script are Script (its code, ports and default values), Node and Log.
- **A plugin replaces a whole tab, and nothing smaller,** to keep it simple. The demo plugin shows how.

What the owner finds wrong today:

- The typography is flat, and nothing clearly separates the sections.
- Buttons look like text fields.
- "Show in the Explorer", "Replace" and "Remove" come right after the outputs, as if they belonged to them.
- The settings of a block, such as Slider, are plain fields below each other, and the unit has a whole line although it is usually one character.
- The hint about ports, "Hide all without a link", the list of ports and the look follow each other without any structure.

## Out of scope

Going through which ports the Home Assistant plugin gives as settings. It is [put off](../README.md#next). Until then, F1 uses what Home Assistant says itself.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Buttons, fields and sections](tickets/01-buttons-fields-and-sections.md) | Done |
| [02 The object in tabs](tickets/02-the-object-in-tabs.md) | Done |
| [03 Settings and measurements](tickets/03-settings-and-measurements.md) | Done |
| [04 The panel of a node](tickets/04-the-panel-of-a-node.md) | Done |
| [05 The settings of blocks](tickets/05-the-settings-of-blocks.md) | Done |
| [06 Check and clean up](tickets/06-check-and-clean-up.md) | Done |
| [07 Values and names from Home Assistant](tickets/07-values-and-names-of-lamps.md) | Done |
| [08 The object beside a flow](tickets/08-the-object-beside-a-flow.md) | Done |
| [09 Hiding unlinked ports in a whole flow](tickets/09-hiding-unlinked-ports-in-a-flow.md) | Done |
| [10 Hiding is a part of the flow, and only settings have a heading](tickets/10-hiding-with-the-flow-and-only-settings.md) | Done |
| [11 Back to the flow one came from](tickets/11-back-to-the-flow-one-came-from.md) | Not started |
