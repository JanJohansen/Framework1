# Plan

The steps from idea to finished framework, and how far we are. Each step ends with something agreed or something that runs.

The tickets of each step, with their status, are in the [work list](../work/README.md). [How we work](workflow.md) describes how a step is carried out, and [investigations](investigations.md) lists what must be researched or tried out along the way.

## Where we are

**Step 5, part 2: the Explorer** is built: the owner has approved the [design](explorer.md), the [spec](../work/5.2-explorer/spec.md) and the [tickets](../work/README.md#52-the-explorer). All 14 tickets are done. The owner still has to check an object of their own home and the look on a phone.

**Step 5, part 3: the property editor** has its [spec](../work/5.3-property-editor/spec.md), ten tickets and the decision in [ADR 0007](adr/0007-administrators-change-configuration-and-user-tags.md). It is built: configuration, secrets, user tags, the checks, the panel editor, inputs and calls, and debug ports. The browser suite passes. Open: the owner's own refusal shown next to a field, the device view in the browser, and the owner's hand check.

**Changed on 2026-12-24:** the Home Assistant plugin makes one object per device, not per entity, and the lamp overview goes. The owner accepted this as [ADR 0008](adr/0008-devices-are-the-objects.md). Its work is [step 4.3](#4-first-working-slice), with the [spec](../work/4.3-devices-as-objects/spec.md).

**Next:** the owner's full review of 5.3 and 4.3 (including the object inspector, which needs visual updates), then part 5.4 (not started).

Part 5.1, the main frame and the admin plugin, is finished: the owner tried it on 2026-12-23.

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
- **4.3 Devices as the objects** ([ADR 0008](adr/0008-devices-are-the-objects.md)). The Home Assistant plugin makes one object for each device, and each entity becomes ports of its device. The per-entity objects, the lamp overview and the Lamps plugin are removed, so the Explorer is where lamps are found and switched. Accepted by the owner on 2026-12-24, with its [spec](../work/4.3-devices-as-objects/spec.md) and six tickets. All six tickets are built: entities are ports of their device, lights are switched there, the lamp overview and the Lamps plugin are gone, and the Explorer finds and switches a device. The owner's check of it by hand is open. It comes after the owner's review of part 5.3 and before part 5.4, since it changes what the Explorer shows.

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
