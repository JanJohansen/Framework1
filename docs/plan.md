# Plan

The steps from idea to finished framework, and how far we are. Each step ends with something agreed or something that runs.

The tickets of each step, with their status, are in the [work list](../work/README.md). [How we work](workflow.md) describes how a step is carried out, and [investigations](investigations.md) lists what must be researched or tried out along the way.

## Where we are

**Step 5, part 2: the Explorer.** The owner has approved the [design](explorer.md), the [spec](../work/5.2-explorer/spec.md) and the split into 14 [tickets](../work/README.md#52-the-explorer). Tickets 01 to 10 are done: every object is in one table, can be filtered and searched, selecting one shows its details with live values, values and events can be followed, objects link to each other, a search in the top bar finds any object, the panel shows which clients use the object and which requests they make, and Programs shows what is running and how busy each one is. Tickets 11 to 13 are done too: Architecture draws who uses whose objects, with the owners on the left, the users on the right, what users ask for in green, what is inside an open program, and no line behind a program. Ticket 14 is next.

**Next:** ticket 14, the path of an object. Part 5.1, the main frame and the admin plugin, is finished: the owner tried it on 2026-12-23.

The first browser is approved with the [administrator code](protocol.md#who-may-connect), and the others under Admin on the page.

## The steps

| Step | Status |
| --- | --- |
| 1. [Object model](#1-object-model) | Done |
| 2. [Core DB](#2-core-db) | Done |
| 3. [Protocol and subscriptions](#3-protocol-and-subscriptions) | Done |
| 4. [First working slice](#4-first-working-slice) | Done |
| 5. [Explorer and admin plugin](#5-explorer-and-admin-plugin) | In progress |
| 6. [Flows](#6-flows) | Not started |
| 7. [Custom node UI](#7-custom-node-ui) | Not started |

### 1. Object model

Agree on objects, types and ports. Result: the [glossary](../GLOSSARY.md) and the first [ADRs](adr/).

### 2. Core DB

Agree on its interface, contents, performance targets, indexes, live queries, persistence, on-demand values, configuration and history. Result: the [Core DB design](core-db.md).

### 3. Protocol and subscriptions

Agree on messages, fan-out rules and reconnecting. Result: the [protocol design](protocol.md).

### 4. First working slice

A server, the Core DB, the Home Assistant plugin in its own process, and a page that lists the lamps and shows their live state. The owner confirmed on 2026-12-23 that everything in it works.

- **4.1 [First working slice](../work/4.1-first-working-slice/spec.md)**, which only reads. It is finished when a test proves the [log example](architecture.md#subscriptions-and-fan-out), without recording: two panels in one browser and one in another cause exactly one subscription at the owner, and none after all have closed.
- **4.2 [Switching lamps](../work/4.2-switching-lamps/spec.md)**, which adds the first way to change something.

### 5. Explorer and admin plugin

The Explorer shows clients, plugins, objects and live subscriptions, and has an architecture view. It comes early because it is the core of the vision and helps debug everything after it.

The step is built in [four parts](main-frame.md#decided-by-the-owner), and the owner tries each one before the next starts:

- **5.1 The [main frame](main-frame.md) and the admin plugin.** The owner approved the [spec](../work/5.1-main-frame-and-admin/spec.md) on 2026-12-23, and then its 16 tickets. Finished the same day.
- **5.2 The [Explorer](explorer.md)**, reading only, with the architecture view. The owner approved the design and then the [spec](../work/5.2-explorer/spec.md) on 2026-12-23, and its 14 tickets.
- **5.3 The property editor**: configuration, tags, inputs and calls.
- **5.4 Object UI from plugins.**

### 6. Flows

First the flow engine, then the flow editor with the generic node look and property editor.

### 7. Custom node UI

A graph node and a script node are the first two examples.
