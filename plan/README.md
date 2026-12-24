# Plan

How far F1 is, what comes next, and every step on the way. [How we work](../docs/how-we-work.md) says how a step is carried out.

**A status is written in one place only.** The status of a part is on this page, and the status of a ticket is in the table at the end of the spec of its part. No other document says how far something is.

## Next

In the suggested order. Everything that is put off until later is added here at once.

| # | What | Waits for |
| --- | --- | --- |
| 1 | [5.5 The look of the UI](5.5-the-look-of-the-ui/spec.md), tickets 08 to 12: what the owner said after trying it. Ticket 12 comes before History, since it changes the names that values are recorded under | The owner starts it in a new session. Ticket 12 also needs an answer to the first of the [questions](questions.md) |
| 2 | 5.6 History: F1 records values and events as the [design](../docs/design/core-db.md#history) says, and each output has a button that shows them. The owner decided on 2026-12-24 that it comes before 5.4. It starts with a spec, and with measuring how SQLite does with compaction | 1. The owner wants it, and 5.4, in the new session |
| 3 | 5.4 Object UI from plugins. It also decides how plugins share the controls of the Explorer. It starts with a design, and it needs that a plugin can describe configuration, see the small things below | 1 and 2 |
| 4 | A review of the code of 5.2, 5.3 and 4.3 against their specs and our rules. It was built quickly, by a smaller model and without the review that [How we work](../docs/how-we-work.md#building-a-part) asks for. The checklists of tickets 02 and 03 of 4.3 are not ticked either, and some lines in tickets of 5.2 and 5.3 are open, such as an owner's refusal that is not shown beside its input | The owner says when |
| 5 | "Type" instead of "kind" everywhere, in code, protocol and documents, as the [glossary](../GLOSSARY.md) says. Left: the output `kind` of a client in the protocol with its tests, `ClientKind`, `outbox.ts`, `own-calls.ts` and `own-on-demand.ts` in the core, `KindsOfLight` in the Home Assistant plugin, and the documents. In the Explorer, `PortType` now means input, output or call, while the glossary uses "port type" for state, event, call and stream, so it needs another name | The owner says when |
| 6 | Who may do what. Today every approved client can set every input and run every call, so anybody can turn off the freezer. An administrator should always be able to, and other users perhaps not. A tag on the object could say that it is protected | A design discussion |

Small things that can be done at any time:

- Tests that went away with the Lamps plugin: a failed command shown to the user, and what is shown when the plugin does not run
- A device that Home Assistant has no contact with gets the same error once for each of its entities, with their technical names, which can fill the top of the object. One error for the whole device would say the same
- The description of a device names its maker twice when the model begins with it, such as "Acme Acme Doorbell"
- A plugin cannot describe the configuration of its objects or types yet. The SDK leaves `config` out of the definition that it sends, without saying so (`definition-messages.ts`), and its types do not have it. Only a patch of the definition works. A plugin with settings needs it, so it comes before 5.4 at the latest
- The first load of 3,000 objects takes 3 to 13 seconds, see [ticket 02 of the Explorer](5.2-explorer/tickets/02-filters-and-search.md)

## Steps and parts

A **step** is a large piece of F1. It is divided into **parts**, and each part has a folder here with a spec and its tickets. The number of a part is its name and not its place in the order.

| Step | Part | Status |
| --- | --- | --- |
| **1. Object model** | Objects, types and ports. Result: the [glossary](../GLOSSARY.md) and the first [decisions](../docs/decisions/) | Done |
| **2. Core DB** | Its interface, performance, live queries, saving and history. Result: the [design](../docs/design/core-db.md) | Done |
| **3. Protocol** | Messages, fan-out and reconnecting. Result: the [design](../docs/design/protocol.md) | Done |
| **4. Home Assistant** | [4.1 First working slice](4.1-first-working-slice/spec.md): a server, the Core DB, the Home Assistant plugin and a page, which only read | Done |
| | [4.2 Switching lamps](4.2-switching-lamps/spec.md): the first way to change something | Done |
| | [4.3 Devices as the objects](4.3-devices-as-objects/spec.md): one object for each device, with the entities as its ports | Done |
| | [4.4 Controlling devices](4.4-controlling-devices/spec.md): lamps, switches, settings and buttons | Done |
| **5. The page** | [5.1 Main frame and admin plugin](5.1-main-frame-and-admin/spec.md) | Done |
| | [5.2 The Explorer](5.2-explorer/spec.md): everything that exists, and how it is connected | Done |
| | [5.3 The property editor](5.3-property-editor/spec.md): configuration, tags, inputs and calls | Done |
| | 5.4 Object UI from plugins: a plugin decides how its own objects look | Not started |
| | [5.5 The look of the UI](5.5-the-look-of-the-ui/spec.md). It comes before 5.4 | Built, and what the owner said about it is left |
| | 5.6 History: what is recorded, and seeing it on each output. It comes before 5.4 | Not started |
| **6. Flows** | First the flow engine, then the flow editor with the generic node look and property editor | Not started |
| **7. Custom node UI** | A graph node and a script node are the first two examples | Not started |

## Open questions

What must be decided or investigated before a later step is in [questions](questions.md).
