# Spec: the look of nodes

A plugin decides what its nodes look like in a flow, from one slot to the whole node. A graph, a button and a slider show what that is good for, and every node can be resized. The owner approved the design 2026-12-25.

[Node UI design](../../docs/design/node-ui.md) · [Flow design](../../docs/design/flows.md#the-flow-editor) · [Object UI](../../docs/design/object-ui.md), which works in the same way in the Explorer

## What it does

- Up to four numbers or booleans are linked to a graph in the flow, which shows what they were and follows what they become.
- A flow can have a button that is pressed and a slider that is moved, right in the drawing.
- Any node can be made larger or smaller.
- Another plugin can give its own objects a look in the flow.

## Decisions

By the owner, 2026-12-25:

- **The flow editor has a generic template, and a plugin fills its slots.** It can also remove parts, such as the heading or the inputs. Examples of the owner are a node that is one big button with one output that sends an event, and a slider with one output, perhaps with a heading, but without inputs.
- **A graph is a block of its own.**
- **The earlier values come from the history,** if they are recorded, and the next ones from the linked sources.
- **All nodes can be resized.** Moving and resizing follow the same grid, whose steps are the dots that are seen.
- **Numbers with different units have a plot each.**
- **D3.js** is used for graphs.
- **Any port can be hidden,** also the most important ones, so that a flow looks simpler.
- **A block that takes several inputs of the same kind** begins with few, and gets another one when the last one is taken.

By the assistant:

- **Only `d3-scale` and `d3-shape` of D3 are used,** since Vue changes the page.
- **Dragging a button moves the node,** and a click presses it.
- **The look that the user chooses for a node** is saved in the drawing.

## Out of scope

Blocks from other plugins, the property editor of the Explorer in the flow editor, and a history browser.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The size of a node](tickets/01-the-size-of-a-node.md) | Done |
| [02 A look for a type](tickets/02-a-look-for-a-type.md) | Done |
| [03 Button and Slider](tickets/03-button-and-slider.md) | Done |
| [04 The graph](tickets/04-the-graph.md) | Done |
| [05 The heat pump of the demo plugin](tickets/05-the-heat-pump.md) | Done |
| [06 Check and clean up](tickets/06-check-and-clean-up.md) | Done |
| [07 Simpler nodes](tickets/07-simpler-nodes.md) | Done |
| [08 Tighter nodes](tickets/08-tighter-nodes.md) | Done |
| [09 The log](tickets/09-the-log.md) | Done |
