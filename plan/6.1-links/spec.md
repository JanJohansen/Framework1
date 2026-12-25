# Spec: links

An output of one object can be linked to an input or a call of another, and F1 carries the data. It is what flows are built on, and other plugins can use it too.

[Links in the protocol](../../docs/design/protocol.md#links) · [Which ports can be linked](../../docs/design/flows.md#which-ports-can-be-linked) · [Flow design](../../docs/design/flows.md)

## Decisions

By the owner, 2026-12-25, for all of step 6:

- **Changes take effect on an explicit deploy,** of one flow at a time. The draft is saved on the server, and can be discarded.
- **After a restart of F1, a link does not repeat what it has carried.** A lamp that was set by hand stays as it is. A new link sets it at once.
- **Ports that do not match cannot be linked,** and nothing is converted without being seen. While a link is drawn, the ports that match are highlighted.
- **The first nodes** are existing objects, a script, toggle, set value, compare, all or any, delay and schedule. Streams, call-outs, a code editor and the graph node come later.
- **A script reaches only its own inputs and outputs.** Only administrators can edit and deploy flows.
- **Each flow has a thread of its own,** so that a script with an endless loop stops only its own flow.
- **F1 stops nodes that are linked in a ring** and never come to rest, and shows an error. Anything smarter waits.
- **A device with many ports shows the main ones** and those that are linked, with a button for the rest.
- **The editor** has the nodes on the left, the drawing in the middle and the property editor on the right, live values, and buttons to zoom in and out and to show all. It shall be technical, but nice to use. On a phone, one can look but not edit.
- The assistant builds all of step 6 without approval in between, adds no dependencies, and tests only with a made-up home.

## Decided while the owner was away

By the assistant, to be looked at by the owner:

- **A ring is stopped by how fast it goes, not by counting steps.** The hub cannot see that an output changed because of an input, since that happens inside another program. It does see that links form a ring, and stops one that carries more than 100 times in a second. A ring that comes to rest, such as a lamp and a toggle that follow each other, is allowed.
- **A link shows what it carried last** in its output `value`. That is how it knows after a restart that nothing has changed.
- **A call can be marked as being for administrators.** It is the smallest thing that makes it possible to protect flows, and does not decide the larger question of who may do what.
- **Links of a plugin that is disabled carry nothing.** Those of one that is only starting do.

## Out of scope

Streams and call-outs, and links that are drawn in the architecture view.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Objects that a plugin saves](tickets/01-objects-that-a-plugin-saves.md) | Done |
| [02 A link carries data](tickets/02-a-link-carries-data.md) | Done |
| [03 Calls for administrators](tickets/03-calls-for-administrators.md) | Done |
| [04 Rings](tickets/04-rings.md) | Done |
| [05 Values from events](tickets/05-values-from-events.md) | Not started |
| [06 Loops](tickets/06-loops.md) | Not started |
