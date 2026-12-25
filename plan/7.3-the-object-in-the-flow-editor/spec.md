# Spec: the object in the flow editor

Whoever draws a flow can see and control the whole device behind a node, without leaving the flow. It is the property editor of the Explorer, also with the look that a plugin has made. The owner approved the answers below 2026-12-25.

[The Explorer in other plugins](../../docs/design/explorer.md#in-other-plugins) · [Flow design](../../docs/design/flows.md#the-flow-editor) · [Framework SDK](../../docs/design/framework-sdk.md#the-ui-of-a-plugin)

## What it does

- The panel at the right of a flow has the object of the selected device: its values with history, its inputs and calls, its configuration, its tags and all the rest.
- A lamp can be turned on from there, to try a flow.

## Decisions

By the owner, 2026-12-25:

- **What is about the node is first,** as before: its name, ports and look. The object itself is below it, just as the Explorer shows it. It is folded together until it is opened, and F1 remembers that.
- **What one does there happens at once,** for those who can do it in the Explorer. It is not a part of the drawing, and the panel says so.
- **A block shows its settings, and not the object behind it.** The button that leads to the Explorer stays.

By the assistant:

- **A plugin can offer a part of its UI to all others,** with `offers`. The Explorer offers the first one.
- **What leads to another object opens the Explorer.** The history opens over the flow.
- **The ports of a device can be folded together too,** since a device with many would otherwise push the object out of sight.

## Out of scope

Showing the object of a block, and changing several devices at the same time.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A part that a plugin offers to others](tickets/01-a-part-that-a-plugin-offers.md) | Done |
| [02 The object in the panel](tickets/02-the-object-in-the-panel.md) | Done |
| [03 Check and clean up](tickets/03-check-and-clean-up.md) | Done |
