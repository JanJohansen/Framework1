# Framework1: starting document

Status: draft, 2026-12-23. Nothing here is implemented.

This document structures the ideas behind Framework1 so they can be decided one at a time. Each section separates what comes **from the project owner** (the original ideas in [JJ_Scratchpad.md](../JJ_Scratchpad.md) and later answers) from what is **proposed** to fill a gap. Proposals are suggestions until agreed. Agreed terms are defined in [GLOSSARY.md](../GLOSSARY.md), and decisions that are hard to reverse are recorded in [docs/adr/](adr/).

## Vision

Framework1 is a plugin-based framework in which everything that runs is represented by a live, typed object: a lamp, a script in a flow, a plugin. Clients find each other's objects through a central registry and exchange data through a central hub.

Three goals drive the design:

1. **The running architecture is visible.** A developer can open the system and see what is actually running and how it is connected, not a diagram someone drew.
2. **Data moves only when someone needs it.** A value is sent only if there is a subscriber, and only once per hop however many subscribers there are.
3. **Plugins are developed independently.** A plugin author needs the public packages and nothing else.

## Fixed so far

- TypeScript everywhere, in one monorepo.
- Bun on the backend, Vue on the frontend.
- A small core that loads nearly everything else as plugins, and never depends on one.
- The Core DB, a live key-object store with indexing, is itself a plugin.
- The Core DB is designed in detail before anything is built on top of it.
- The Core DB and the clients hold as few values as possible: only the latest value of each state they handle a subscription for.
- A type can mark a state as searchable. The Core DB always holds and indexes the latest value of such a state ([ADR 0001](adr/0001-core-db-holds-few-values.md)).
- Objects marked `persist: true` are saved in SQLite by the Core DB.
- The Core DB can record the history of selected states and events. Configurable policies decide how recordings are compacted and deleted as they age.
- A subscription can ask for history, by time or by number of entries.
- Type names contain a version, and a plugin's own types start with its name: `hue.lamp@1`.
- A client can be anything that implements the protocol: a browser, a background program, or a device such as an ESP32.
- Stream data passes through the server but not through the Core DB. Direct connections between clients are a separate, later discussion.
- The first use is a personal home system: under 1,000 objects, under 1,000 updates per second in total, and 1 to 100 streams. The design must be able to grow into something much larger, such as an industrial automation platform.
- The core runs on Bun for now. A later version may be written in Rust.

## Overview

```
 Browser                 Server                            Plugin process
+------------------+    +---------------------------+    +------------------+
| Vue components   |    | Core                      |    | Plugin code      |
|   |  |  |        |    |   plugin loading          |    |   |              |
| Client library   |<-->|   hub: message routing    |<-->| Client library   |
|   one sub per    |    |        and fan-out        |    |   owns objects,  |
|   output         |    |                           |    |   sends only if  |
+------------------+    | Core DB (plugin)          |    |   subscribed     |
                        |   objects, types, indexes |    +------------------+
                        |   history                 |
                        +---------------------------+
```

A browser and a plugin process are both **clients**. They use the same client library and the same protocol. The difference is only in what they do: a plugin mostly owns objects, a browser mostly subscribes to them.

## Room to grow

**From the project owner.** Start small, but keep the way open to much larger systems and to a core written in Rust.

**Proposed.** Most things can be improved when the need arises. Three are expensive to change later, so they should be right from the start:

- **The protocol is defined independently of TypeScript.** Messages are documented and described by schemas, so a Rust core or any other client can implement them.
- **Only plain data crosses the border between the core and a plugin**, even when both run in the same process. Shared objects or functions would tie the plugin to a core written in TypeScript.
- **IDs and messages do not assume a single server**, even though the first version has only one.

## Objects

**From the project owner.** A client announces objects with minimal data: an ID, one or more types, and possibly tags. Types and tag values are arrays of strings, so an object can be several things at once. An object can also carry owner and location information. In code it is called `LiveObject`, because TypeScript already has an `Object`.

```json
{
  "id": "hue/lamp-3",
  "type": ["device@1", "lamp@1", "hue.lamp@1"],
  "tags": { "room": ["living room"] }
}
```

**Proposed.**

- **Owner.** The client that announced the object. The hub knows this from the connection, so it is never sent. Only the owner publishes the object's outputs.
- **ID.** Chosen by the owner, stable across restarts, and prefixed with the client's name. Two plugins then cannot collide, and the hub can route a message from the ID alone. The cost is that an object cannot move to another owner and keep its ID.
- **Location.** This could mean two things, and they should stay separate:
  - *Where it is physically*, such as a room. Start with tags. Add a place hierarchy (house, floor, room) only when a feature needs it.
  - *Where it runs*, meaning host and process. This belongs to the owning client, so it can be looked up instead of repeated on every object.
- **Tags from two sources.** A plugin announces a lamp, then a user tags it "living room". When the plugin restarts and announces the lamp again, the user's tag must survive. Tags set by the owner and tags set by users therefore need to be stored separately and merged on read.

### Configuration

**From the project owner, to be discussed later.** The configuration of an object is stored in the object itself, possibly in a section called `config`. It rarely changes. In the UI, a user can choose to enable a configuration field as an input. It then works like a state input, but is shown in a section of its own.

Points for that discussion:

- Configuration is set by a user and must survive a restart, while state is published by the owner. The Core DB therefore has to store it permanently and hand it to the owner when the owner connects.
- A type should describe its configuration fields just as it describes ports, so the generic property editor can show them.
- When a field is enabled as an input and connected, there are two values: the stored one and the incoming one. See [question 5](#open-questions).
- The term for a single field is not settled. "Property" is a candidate, as the project owner uses that word for TypeScript objects.

## Types

**From the project owner.** Plugins and clients register types so the rest of the system knows them. A type name contains a version, so that different iterations of a type can be told apart: `lamp@1`. A type that belongs to a plugin starts with the plugin's name and a dot: `hue.lamp@1`. A small set of types without a prefix is shared by everyone. Type information should help both the programmer and the user of the flow editor.

**When two types on one object have a port with the same name**, the object gets one shared port if the definitions are identical. If they differ, the object is refused with a clear error. The author can avoid this by giving the ports different names, such as `lampOn` and `speakerOn`.

**Proposed.**

- **A type describes ports.** Announcements stay small because an object names its types and does not repeat their definitions.
- **An object may add its own ports.** A script needs this, since every script can have different ones.
- **`type` is an ordered list, not a hierarchy.** An object with `["device@1", "lamp@1"]` has the ports of both. The order matters only for the UI (see [User interface](#user-interface)).
- **Definitions are readable at runtime.** The generic property editor and the flow editor need to know the form of each value, which TypeScript types alone cannot tell them. Send JSON Schema over the network and derive the TypeScript types from the same source.
- **Versions are whole numbers that change only when old users of the type would break.** See [question 2](#open-questions).

## Ports

**From the project owner.** An object's inputs and outputs are its ports. Each port has a port type (state, event, call or stream) and carries data of a value type.

In code, an object's call inputs are found in `calls` and its call outputs in `callOuts`. Both are named from the object's own point of view: calls are made **to** it, and call-outs are made **from** it.

| Port type | As an output | As an input | A new subscriber receives |
| --- | --- | --- | --- |
| State | A current value, published by the owner | A value others ask the owner to apply | The current value |
| Event | Something happened, with data if needed | Under discussion, see [Events and calls](#events-and-calls) | Nothing earlier, unless [history](#history) is requested |
| Call | A call-out: the object calls another object | A call: others call this object | Not applicable |
| Stream | Continuous data the object delivers | Continuous data the object receives | Data from now on |

State and events often describe the same thing from two sides. A tape deck has the events started, paused and stopped, while its state is stopped, starting, playing or stopping.

Two consequences to be aware of:

- **A lamp has `on` twice.** The input is what someone asked for and the output is what the lamp reports. They differ while the lamp is switching, or when it is unplugged.
- **An event has no current value.** A log panel that only subscribes opens empty and stays empty until the next line arrives. Earlier lines have to come from the [history](#history).

### Connecting ports

**From the project owner.** Five combinations of output and input can be connected:

| Output | Input | What happens |
| --- | --- | --- |
| State | State | The input follows the output. It gets the current value at once, and then each new value. |
| Event | State | The event sets the input once, and the input keeps the value as its state. |
| Event | Call | The event makes the call. Its data becomes the arguments, and the result is discarded. |
| Call-out | Call | The call-out makes the call and gets the result. It is connected to exactly one call. |
| Stream | Stream | The input receives each value. The source runs only while it has a receiver. |

### Events and calls

**From the project owner, under discussion.** Is an event anything more than a call whose result is ignored? See [question 1](#open-questions).

The result is not the main difference. What differs is who decides where it goes, and what it means if nobody is there:

| | Event output | Call-out |
| --- | --- | --- |
| Who chooses the receiver | The receivers, by connecting | The object that makes the call |
| Number of receivers | None, one or many | Exactly one |
| Nobody there | Normal | An error |
| Examples | A doorbell is pressed | A door is told to unlock |

**Proposed.** Keep both as outputs, but have only calls as inputs. An object that receives something cannot tell, and need not know, whether an event or a call-out caused it. There are then three port types for inputs (state, call, stream) and four for outputs (state, event, call-out, stream).

### Value types

**From the project owner.** A value type has a `type` that gives its name and version, just like an object type. The framework defines the standard ones, such as number, boolean, string, date and time. Plugins can add their own.

```ts
{ type: "climate.temperature@1", base: "number@1", unit: "°C" }
```

The exact format is settled together with the object model.

**Proposed.** Every port type needs value types: a state has one for its value, an event for its data, a stream for its content, and a call has one for its arguments and one for its result. Two ports can be connected when their value types match.

## Core DB

**From the project owner.** A live key-object store with indexing that collects node data.

**Proposed split with the core.** The core handles connections, message routing and fan-out. The Core DB stores objects and types, and answers queries.

**Proposed contents.**

| Data | Kept in the Core DB? | Survives a server restart? |
| --- | --- | --- |
| Object records: ID, types, owner's tags | Yes | With `persist: true`. Otherwise owners announce them again |
| Type definitions | Yes | No need, plugins register them again |
| User's tags, configuration, flows | Yes | Yes, see [Persistence](#persistence) |
| Latest value of a [searchable state](#searchable-state) | Yes | No need, owners send it again |
| Latest value of any other state | No, the hub holds it while someone subscribes | No |
| [History](#history) of a recorded state or event | Yes, up to a limit | Yes |
| Stream data | No | No |

**Indexes.** ID, type, tag, owner, and searchable state.

**Live queries.** "All objects of type `lamp` in the living room" is something a client subscribes to. It receives the current matches, then changes as objects appear, change or disappear. Identical queries share one subscription, like outputs do.

**When an owner disconnects.** Its objects are marked offline rather than removed, so a flow or a dashboard that refers to them does not break during a plugin restart. When they are finally removed is still to be decided.

### Persistence

**From the project owner.** The Core DB saves objects marked `persist: true` in SQLite.

**Proposed.**

- **A saved object exists before its owner does.** After a server restart it is present but offline until its owner connects.
- **What a user has set must not disappear silently.** A user can tag or configure an object that is not marked. Either that is saved anyway, or the object becomes persistent at that moment. See [question 6](#open-questions).
- **History is saved in SQLite too, but in a separate file**, because it grows far larger and is written far more often.

### Searchable state

**From the project owner.** A query such as "all lamps that are on" should work, even though most values are not stored. A type therefore marks a state as searchable in its definition, with `searchable: true`. Events are not affected, because they have no current value.

```ts
outputs: {
  on: { portType: "state", valueType: "boolean@1", searchable: true },
  power: { portType: "state", valueType: "number@1" },
}
```

The exact format is settled together with the object model.

**Proposed.** The Core DB subscribes to a searchable output on every object of the type, keeps the latest value and indexes it.

- **The cost is low**, because only changes are sent. A lamp switched ten times a day costs ten small messages.
- **Mistakes are visible.** The author of a type cannot always foresee how often a value will change. The hub counts updates per output, so the architecture view can point out a searchable state that changes too often.
- **Querying a state that is not searchable is refused** with a clear error. Later, the Core DB could answer such a query by subscribing to that output on all matching objects for as long as the query is open. Queries would be written the same way.
- **The value of an offline object is kept** but marked as possibly outdated.

### History

**From the project owner.** The Core DB can record selected states and events, chosen individually for each port, and return earlier entries on request. Recording calls and streams may be added and is discussed later.

#### Asking for history

**From the project owner.** The subscribe request takes an optional parameter that says how far back to go, either in time or in number of entries. A log panel then gets the history first and new events after that.

```ts
{ history: { entries: 100 } }   // the 100 latest entries
{ history: { seconds: 3600 } }  // everything from the last hour
```

**Proposed.**

- **One request, no gap.** The reply is the history followed by new entries. With two separate requests, an event that arrives between them would be lost or shown twice.
- **Time is given as a duration**, counted back by the server, so a client with a wrong clock still gets the right period. Fetching an older period without subscribing, for a graph of last March, is a separate request.
- **Entries are numbered per port.** The client library can then fetch history for a new panel and join it to a subscription it already has.

#### Recording policies

**From the project owner.** A policy describes how a recording is compacted as it ages. Overall persistence settings then apply a second layer to the whole history: harder compaction later, and finally deletion. All of it follows configurable rules. For a temperature:

| Age | What is kept | Set by |
| --- | --- | --- |
| Up to 30 days | Every entry | Policy of the recording |
| 30 days to 1 year | One entry per hour | Policy of the recording |
| 1 to 5 years | Fewer still, for example one entry per day | Overall settings |
| Over 5 years | Nothing | Overall settings |

A temperature sent once a minute then takes about 53,000 entries over five years, instead of 2.6 million.

**Proposed.**

- **Policies have names and are reused.** All temperatures can follow one policy, and changing it changes them all.
- **A compacted entry holds average, minimum, maximum and count.** An average alone would hide a short peak, which is often the interesting part.
- **Averages are weighted by time.** Only changes are sent, so a value that lasted 50 minutes must count for more than one that lasted 10.
- **Not everything has an average.** For on/off values, a compacted entry can hold how long each value lasted. For events it can hold the count. Text such as log lines cannot be compacted, only kept or deleted.
- **A reply says how detailed it is.** History that goes far back mixes full and compacted entries, and a graph needs to know which period each one covers.

#### What recording costs

**Proposed.**

- **Recording is a subscription.** The Core DB subscribes like any other client, so the owner still sends everything once. A recorded output is therefore always being sent, even when nobody is looking, which is the reason to select what is recorded. Recording everything at 1,000 updates per second would produce 86 million entries a day before compaction.
- **The type suggests and the user decides.** The type of a script can suggest recording `log` with a certain policy, and a user can change that for each object.
- **Storage has its own interface inside the Core DB**, so it can later be replaced by a dedicated time-series database.

### Performance and indexes

**From the project owner, to be discussed in step 2.** The Core DB is the foundation of everything else, so its performance, its complexity and the way its indexes are made must be discussed before it is built.

Points for that discussion:

- **Targets.** How many objects, open queries and changes per second should it handle, and how fast should it answer? The first use needs under 1,000 objects and 1,000 updates per second. The design should be tested well above that, for example with 100,000 objects.
- **Live queries are probably the hard part.** Finding all lamps once is easy. The cost lies in finding out, for every change, which of the open queries it affects, without running them all again.
- **How indexes are made.** Types, tags and owners suit a simple lookup from a value to a set of objects. Searchable numbers, as in "temperature above 25", need a sorted index. Every index makes each change more expensive.
- **What a query can express.** Combining conditions with "and" is simple. "Or", "not" and sorting add complexity, so they should be included only if they are needed.
- **Memory and SQLite.** Queries can be answered from memory, with SQLite used only for saving. Saving should not delay live updates, but then a crash can lose the latest changes. How much may be lost?
- **Measuring.** Compare a few designs with a prototype before choosing one.

## Subscriptions and fan-out

**From the project owner.** Several views of the same output in one browser cause one subscription to the server. When the last one closes, the subscription is cancelled. The same principle applies at every point where data fans out.

| Fan-out point | Many | One |
| --- | --- | --- |
| Client library | Components in one browser tab | Subscription to the hub |
| Hub | Clients | Subscription to the owner |
| Owner | Subscribers of any kind | Reason to produce the data at all |

Several tabs in one browser could share a connection too. That can be added inside the client library later without changing the protocol.

The log example, step by step:

1. A panel shows the `log` output of a script. The client library has no subscription to it, so it asks the hub.
2. The hub has none either, so it asks the owner, which starts sending log events.
3. A second panel in the same browser opens the same log. The client library adds it locally, and no second subscription is made.
4. A second browser opens the same log. The hub adds it, and the owner notices nothing.
5. Panels close. Each client cancels when its last panel closes, the hub cancels when its last client does, and the owner stops sending.

This assumes that `log` is not recorded. If it is, the Core DB is one more subscriber, and the owner keeps sending after the last panel has closed.

**Proposed rules.**

- **Cancelling waits briefly.** Moving between two pages often closes a panel and opens the same one again. A short delay avoids cancelling and resubscribing.
- **Late joiners get the latest state locally.** Every fan-out point holds the latest value of each state it is subscribed to, and hands it to a new subscriber at once. It does not keep past events. A panel that wants those gets them from the [history](#history).
- **Slow receivers do not slow others down.** For state, skip to the latest value. For events, queue up to a limit and then report how many were lost. For streams, let the stream's type decide.

## Network protocol

**From the project owner.** A defined protocol towards any kind of client.

**Proposed.**

- WebSocket as the first transport, because browsers and Bun both support it. The protocol does not depend on it.
- JSON messages first, as they are easy to inspect. Stream data is binary and uses a connection of its own, so that a video stream cannot delay a light switch.
- After subscribing, updates carry a short number instead of the full object ID and port name.
- A version number and credentials in the first message, even if the first implementation accepts everyone.

The message groups needed are: connect, register type, announce or withdraw object, query, subscribe (optionally with history) or cancel, publish, call and reply, and open or close stream.

**"Via a central hub, but only where needed"** means that data is sent only when someone subscribes. It does not mean that clients bypass the hub. Two clients that are both connected to the server have no connection to each other, so stream data passes through the server too, without touching the Core DB. The hub sets up every stream, which also makes it visible in the architecture view. Direct connections between clients may be considered later.

## Plugins

**From the project owner.** A plugin can provide any modular part that the framework can take in:

- Object types and value types
- Objects
- Background programs that run in their own process, as clients
- Node definitions for flows. A node definition consists of an object type, code that runs on the server for each object of that type, and UI for the inside of the node and for its configuration

This needs more detail. See [question 4](#open-questions).

### Where a plugin runs

**Proposed.** The Core DB is a plugin, but every other plugin needs it in order to register anything, and every query goes through it. Putting it in a separate process would add a hop to all of that. Two ways of hosting are therefore needed, with one plugin API:

- **Own process**, the default. A crash affects only that plugin, which the core restarts.
- **Inside the server process**, for trusted infrastructure such as the Core DB.

A plugin should not be able to tell the difference, so the API is asynchronous and exchanges only plain data in both cases.

### What a plugin contains

**Proposed.** A manifest with the plugin's name and version, and any of these four parts:

| Part | Contains | Runs in |
| --- | --- | --- |
| Types | Definitions of object types and value types | Nowhere, it is only data |
| Program | Code that connects as a client and owns objects | A process of its own |
| Nodes | Code for each object that a flow creates | The flow engine |
| UI | Vue components for nodes and their configuration | The browser |

## Flows

**From the project owner.** A flow-based editor in which nodes represent objects. Flows run on a server.

**Proposed.**

- The flow engine and the flow editor are the two parts of one plugin.
- A node either **refers to** an existing object, such as a lamp owned by another plugin, or **is created by** the flow, such as a script node. In the second case the flow engine owns the object. Deleting the first kind of node leaves the lamp alone, and deleting the second removes the object.
- A wire between two nodes in the same engine is handled inside the engine. It reaches the hub only when someone outside subscribes, for instance to show live values in the editor.
- Script nodes run user-written code, so an endless loop in one must not stop the engine. How to isolate them is a design topic of its own.

### Look of the flow editor

**From the project owner.** An early sketch of how ports and connections could look, for when the editor is built. It shows the five combinations from [Connecting ports](#connecting-ports).

![Five rows, each with an output connected to an input, using a different colour, line and shape for each port type](images/connection-rules.png)

| Output | Colour | Line | Shape at the ends |
| --- | --- | --- | --- |
| State | Blue | Solid | Circle |
| Event | Yellow | Dashed | Diamond |
| Call | Purple | Double | Square |
| Stream | Green | Thick | Upright bar |

The connection takes the look of the output, while each end takes the shape of its own port.

## User interface

**From the project owner.** Nodes have a general look and a general property editor, generated from their inputs and outputs. A node can customise both, for example to show a graph in the flow or a code editor for a script.

**Proposed.**

- The generic look and property editor are always available, so a plugin without any UI code is still usable.
- A plugin supplies custom Vue components **per type**. If several of an object's types have a custom look, the first in its `type` list is used. The property editor instead shows one section per type.
- Custom components receive the object through the client library, so they share subscriptions like everything else.
- Plugins are built separately, so their components must be loaded at runtime while sharing one copy of Vue. This is the least certain part of the UI and should be prototyped early.

## Seeing the running architecture

**From the project owner.** A developer can see the actual architecture of what is running, because everything is an object.

**Proposed.**

- Clients, plugins and flows are announced as objects with their own types. The architecture view is then an ordinary client with no special access.
- Subscriptions are **not** objects. Watching them would create more subscriptions, which would themselves have to be shown. The hub instead offers a call that lists them, and a counter of messages and bytes per connection.

## Proposed monorepo layout

```
apps/
  server/       Starts the core and the configured plugins
  web/          Vue application shell
packages/
  protocol/     Message and object definitions, no dependencies
  client/       Connection, objects, shared subscriptions (Bun and browser)
  core/         Plugin loading, hub, fan-out
  ui/           Generic node look and property editor
plugins/
  core-db/      Object store, indexes, queries, history
  flow/         Flow engine and editor
  example-lamp/ Small plugin used in tests and as a template
```

Dependencies point one way: plugins use `client`, `ui` and `protocol`. `core` uses `protocol`, and defines the interface that `core-db` implements. Only `apps/server` knows which plugins are installed.

Folders are created when they get content, not up front.

Still to be agreed, before any code is written:

- **Workspace tool.** Bun has workspaces built in, so no extra tool is needed to begin with.
- **Package names**, for example `@framework1/client`.
- **The inside of a plugin folder.** A plugin can have a server part and a UI part, which run in different places but belong together.
- **Where tests are placed**: next to the code or in a folder of their own.
- **Plugins outside this repo.** Independent plugin developers need the public packages without a copy of the monorepo.

## Plan

Each step ends with something agreed or something that runs.

**Current step: 1.** The main terms are agreed. Next are events and calls, versions, and the workspace and folder structure. After that comes the Core DB.

1. **Object model.** Agree on objects, types and ports. Result: `GLOSSARY.md` and the first ADRs.
2. **Core DB.** Agree on its interface, contents, performance targets, indexes, live queries, persistence, searchable state, configuration and history. Result: a design document.
3. **Protocol and subscriptions.** Agree on messages, fan-out rules and reconnecting. Result: a design document.
4. **First working slice.** A server, the Core DB, the example lamp plugin in its own process, and a page that lists lamps and switches them. It is finished when a test proves the log example above, without recording: two panels in one browser and one in another cause exactly one subscription at the owner, and none after all have closed.
5. **Architecture view.** A page showing clients, plugins, objects and live subscriptions. It comes early because it is the core of the vision and helps debug everything after it.
6. **Flow engine**, then **flow editor** with the generic node look and property editor.
7. **Custom node UI**, with a graph node and a script node as the first two examples.

[workflow.md](workflow.md) describes how each step is carried out.

## Open questions

In the order they block progress.

| # | Question | Blocks step | Suggested answer |
| --- | --- | --- | --- |
| 1 | Are events and calls different, and which of them can be inputs? | 1 | Different as outputs. As inputs, only calls. See [Events and calls](#events-and-calls). |
| 2 | How do versions of a type work together? | 1 | Searching for `lamp` finds every version, and `lamp@1` only that one. An object may list several versions to support older clients. |
| 3 | Is there a shared type for abilities, such as `switchable@1`? | 1 | Yes, as an object type. It defines `on` once, for lamps, speakers and everything else that can be switched. |
| 4 | Are the four parts in [What a plugin contains](#what-a-plugin-contains) right? | 1 | Yes. |
| 5 | What happens to the stored value when a configuration field is connected as an input? | 2 | The incoming value applies while connected. The stored value is kept and returns afterwards. |
| 6 | What does `persist: true` save, and who sets it? | 2 | The object record, user's tags, configuration and latest states. The type sets it, and a user can change it for each object. |
| 7 | Who decides what is recorded, and with which policy? | 2 | The type suggests, the user decides for each object. |
| 8 | May a single recording be kept longer than the overall settings allow? | 2 | Only if a user exempts it explicitly. |
| 9 | May trusted plugins run inside the server process? | 2 | Yes, with the same API. |
| 10 | When is an offline object removed? | 2 | When its owner withdraws it or a user deletes it. |
| 11 | Who may connect, and what may they do? | 3 | Start on a trusted network with a token per client. Design permissions before any wider use. |
| 12 | Will there be more than one server? | 3 | One for now. |
| 13 | What are the workspace, package and folder structures? | 4 | The layout in [Proposed monorepo layout](#proposed-monorepo-layout), with Bun workspaces. |
| 14 | Do flow edits take effect immediately or on an explicit deploy? | 6 | Explicit deploy. |
| 15 | Can calls and streams be recorded too? | None | Decide after states and events work. |
| 16 | Can two clients exchange stream data directly? | None | Decide when the server becomes a bottleneck. |
