# Spec: the flow engine

Flows run on the server. Each is an object that is created, saved, deployed and removed with calls, so that everything works without a page.

[Flow design](../../docs/design/flows.md) · [Decisions of the owner](../6.1-links/spec.md#decisions) · [ADR 0013](../../docs/decisions/0013-a-flow-is-a-drawing-that-is-deployed.md) · [ADR 0014](../../docs/decisions/0014-each-flow-has-a-thread.md)

## Out of scope

Nodes from other plugins, and scripts that call other objects and wait for the result.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Flows that are saved and deployed](tickets/01-flows-that-are-saved-and-deployed.md) | Done |
| [02 The ready-made nodes](tickets/02-the-ready-made-nodes.md) | Done |
| [03 Scripts](tickets/03-scripts.md) | Done |
| [04 A flow that hangs](tickets/04-a-flow-that-hangs.md) | Done |
| [05 Turning a flow off](tickets/05-turning-a-flow-off.md) | Not started |
| [06 Writing scripts](tickets/06-writing-scripts.md) | Not started |
