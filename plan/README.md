# Plan

How far F1 is, what comes next, and every step on the way. [How we work](../docs/how-we-work.md) says how a step is carried out.

**A status is written in one place only.** The status of a part is on this page, and the status of a ticket is in the table at the end of the spec of its part. No other document says how far something is.

## Next

In the suggested order. Everything that is put off until later is added here at once.

| # | What | Waits for |
| --- | --- | --- |
| 1 | Step 6, the flows: agree on the design, and then build it | The owner's answers |
| 2 | "Type" instead of "kind" everywhere, in code, protocol and documents, as the [glossary](../GLOSSARY.md) says. Left: the output `kind` of a client in the protocol with its tests, `ClientKind`, `outbox.ts`, `own-calls.ts` and `own-on-demand.ts` in the core, `KindsOfLight` in the Home Assistant plugin, and the documents. In the Explorer, `PortType` now means input, output or call, while the glossary uses "port type" for state, event, call and stream, so it needs another name | Nothing. The owner wants it before step 6 |
| 3 | Who may do what. Today every approved client can set every input and run every call, so anybody can turn off the freezer. An administrator should always be able to, and other users perhaps not. A tag on the object could say that it is protected | Other people than the owner use F1. Until then the owner accepts the risk, 2026-12-25 |
| 4 | History from Home Assistant, which has recorded for longer than F1. It could fill the time before F1 recorded, and the gaps when F1 was not running. The owner would like it. Its states are kept for some days, and its averages for each hour for much longer | A design, after step 6 |
| 5 | A history browser: a page of its own that shows history in much more detail, such as several values in one graph, events beside them, and zoom | A design, after step 6 |
| 6 | The token of Home Assistant in the configuration of the plugin instead of in `.env`. It would then be saved in the database of F1 as readable text, and be changed from a page, so it first needs a decision about how secrets are kept. The object of a plugin, such as `plugin/home-assistant`, also needs to get configuration, which only the objects that a plugin announces have now | A discussion of security. The owner keeps it in `.env` for now, 2026-12-25 |
| 7 | The settings for the brightness of Matter lamps in percent. Home Assistant has them from 0 to 255, where 255 means that nothing is set, so a percentage also needs a way to say "nothing" | Nothing. The owner wants it before step 6 |
| 8 | A faulty node that cannot stop other flows: a script with an endless loop, and nodes that are linked in a ring. See the [questions](questions.md#to-investigate) | An investigation, after the first flows work |

Small things that can be done at any time:

- A way for a type to say that a text cannot be empty, such as an address in the configuration. The Explorer then refuses it
- Recording policies that users add themselves, such as one that keeps everything for ever. Until then, the ages of the three can be changed. It needs a call that makes the object, and a place in the Explorer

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
| | [5.4 Object UI from plugins](5.4-object-ui-from-plugins/spec.md): a plugin decides how its own objects look | Done |
| | [5.5 The look of the UI](5.5-the-look-of-the-ui/spec.md). It comes before 5.4 | Done |
| | [5.6 History](5.6-history/spec.md): what is recorded, and seeing it on each output. It comes before 5.4 | Done |
| **6. Flows** | First the flow engine, then the flow editor with the generic node look and property editor | Being designed |
| **7. Custom node UI** | A graph node and a script node are the first two examples | Not started |

## Open questions

What must be decided or investigated before a later step is in [questions](questions.md).
