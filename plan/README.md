# Plan

How far F1 is, what comes next, and every step on the way. [How we work](../docs/how-we-work.md) says how a step is carried out.

**A status is written in one place only.** The status of a part is on this page, and the status of a ticket is in the table at the end of the spec of its part. No other document says how far something is.

## Next

In the suggested order. Everything that is put off until later is added here at once.

| # | What | Waits for |
| --- | --- | --- |
| 1 | A graph in a node (7.2), as the first example of a node whose look a plugin decides. After it comes the property editor of the Explorer in the flow editor (7.3) | The owner to confirm the [design](../docs/design/node-ui.md), with three [questions](questions.md#custom-node-ui) |
| 2 | Who may do what. Today every approved client can set every input and run every call, so anybody can turn off the freezer. An administrator should always be able to, and other users perhaps not. A tag on the object could say that it is protected | Other people than the owner use F1. Until then the owner accepts the risk, 2026-12-25 |
| 3 | History from Home Assistant, which has recorded for longer than F1. It could fill the time before F1 recorded, and the gaps when F1 was not running. The owner would like it. Its states are kept for some days, and its averages for each hour for much longer | A design, after step 6 |
| 4 | A history browser: a page of its own that shows history in much more detail, such as several values in one graph, events beside them, and zoom | A design, after step 6 |
| 5 | The token of Home Assistant in the configuration of the plugin instead of in `.env`. It would then be saved in the database of F1 as readable text, and be changed from a page, so it first needs a decision about how secrets are kept. [Admin can show it](../docs/architecture.md#configuration-of-a-plugin) already | A discussion of security. The owner keeps it in `.env` for now, 2026-12-25 |
| 6 | A faulty node: what a thread for each flow does not solve. See the [questions](questions.md#to-investigate) | An investigation, after the first flows work |
| 7 | A backup of all of F1, with approved clients, configuration, user tags and history. Exporting covers only flows and script types | The owner wants it |

Small things that can be done at any time:

- Filters below the search in the flow editor, such as the flows that have stopped, or the objects of one room. The owner suggested it as something to consider. The objects are already divided by room or type, so it can be seen first whether more is needed
- What the two values of a boolean mean, such as "true (open)" for a door
- The ports of a script can be on or off, a number, a text or anything. A choice, such as the mode of a heat pump, would let its output go to such an input
- The log of a script from before it was selected
- A plugin that replaces a whole node in a flow, or removes its heading. The [architecture](../docs/architecture.md#when-one-plugin-builds-on-another) describes it, and the first version of the template keeps both
- Compressing the files of the page on their way to the browser. The code editor is 12 MB, and would be 2.8 MB. It matters only on a slow network, since the browser keeps them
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
| **6. Flows** | [6.1 Links](6.1-links/spec.md): F1 carries data from an output to an input | Done |
| | [6.2 The flow engine](6.2-flow-engine/spec.md): flows that run on the server | Done |
| | [6.3 The flow editor](6.3-flow-editor/spec.md): drawing them, with the generic node look and property editor | Done |
| | [6.4 Script types](6.4-script-types/spec.md): a script that is made once and used in many flows, in versions, and default values for inputs | Done |
| | [6.5 Export and import](6.5-export-and-import/spec.md): flows and script types as files, and replacing a device with all its links | Done |
| **7. Custom node UI** | [7.1 The code editor](7.1-code-editor/spec.md): suggestions and mistakes in scripts, and a large window | Done |
| | 7.2 A graph in a node, as the first example of a node whose look a plugin decides | Not started |
| | 7.3 The property editor of the Explorer in the flow editor | Not started |

## Open questions

What must be decided or investigated before a later step is in [questions](questions.md).
