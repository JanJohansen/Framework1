# Framework1: starting document

Status: draft, 2026-12-23. Nothing here is implemented.

This document structures the ideas in [Notes.md](../Notes.md) so they can be decided one at a time. Each section separates what comes **from the notes** from what is **proposed** to fill a gap. Proposals are suggestions until agreed. When one is agreed, its terms move to `GLOSSARY.md`, and the decisions that are hard to reverse get an ADR in `docs/adr/`.

## Vision

Framework1 is a plugin-based framework in which everything that runs is represented by a live, typed object: a lamp, a function node in a flow, a plugin. Clients find each other's objects through a central registry and exchange data through a central hub.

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
                        +---------------------------+
```

A browser and a plugin process are both **clients**. They use the same client library and the same protocol. The difference is only in what they do: a plugin mostly owns objects, a browser mostly subscribes to them.

## Objects

**From the notes.** A client announces objects with minimal data: an ID, one or more types, and possibly tags. Types and tag values are arrays of strings, so an object can be several things at once. An object can also carry owner and location information.

```json
{
  "id": "lighting/lamp-3",
  "type": ["device", "lamp"],
  "tags": { "room": ["living room"] }
}
```

**Proposed.**

- **Owner.** The client that announced the object. The hub knows this from the connection, so it is never sent. Only the owner publishes the object's outputs.
- **ID.** Chosen by the owner, stable across restarts, and prefixed with the client's name. Two plugins then cannot collide, and the hub can route a message from the ID alone. The cost is that an object cannot move to another owner and keep its ID.
- **Location.** The notes could mean two things, and they should stay separate:
  - *Where it is physically*, such as a room. Start with tags. Add a place hierarchy (house, floor, room) only when a feature needs it.
  - *Where it runs*, meaning host and process. This belongs to the owning client, so it can be looked up instead of repeated on every object.
- **Tags from two sources.** A plugin announces a lamp, then a user tags it "living room". When the plugin restarts and announces the lamp again, the user's tag must survive. Tags set by the owner and tags set by users therefore need to be stored separately and merged on read.

## Types

**From the notes.** Plugins and clients register types so the rest of the system knows them.

**Proposed.**

- **A type describes inputs and outputs.** Announcements stay small because an object names its types and does not repeat their definitions.
- **An object may add its own inputs and outputs.** A script node needs this, since each one can have different ones.
- **`type` is an ordered list, not a hierarchy.** An object with `["device", "lamp"]` has the inputs and outputs of both. The order matters only for the UI (see [User interface](#user-interface)).
- **Definitions are readable at runtime.** The generic property editor and the flow editor need to know the shape of each value, which TypeScript types alone cannot tell them. Send JSON Schema over the network and derive the TypeScript types from the same source.

Independent plugins will sooner or later disagree about a name, so two rules are needed: what happens when two plugins define `lamp` differently, and what happens when two types on one object both define an input called `on`. See [question 5](#open-questions).

## Inputs and outputs

**From the notes.** Objects have inputs and outputs, which can be state, events, calls or callees, and streams of any kind (audio, video, telemetry).

**Proposed.** Four kinds, each usable in both directions. "Callee" is then not a separate kind but the input side of a call.

| Kind | As an output | As an input | A new subscriber receives |
| --- | --- | --- | --- |
| State | A current value, published by the owner | A value others ask the owner to apply | The current value |
| Event | Something happened | Something the object reacts to | Nothing earlier, unless the output keeps a history |
| Call | The object calls another object | The object answers a call (callee) | Not applicable |
| Stream | Continuous data the object produces | Continuous data the object consumes | Data from now on |

Two consequences to be aware of:

- **A lamp has `on` twice.** The input is what someone asked for and the output is what the lamp reports. They differ while the lamp is switching, or when it is unplugged.
- **A log needs a history.** If events are never replayed, a log panel opens empty and stays empty until the next line arrives. An event output should be able to declare that it keeps its last N events.

## Core DB

**From the notes.** A live key-object store with indexing that collects node data.

**Proposed split with the core.** The core handles connections, message routing and fan-out. The Core DB stores objects and types, and answers queries.

**Proposed contents.**

| Data | Kept in the Core DB? | Survives a server restart? |
| --- | --- | --- |
| Object records: ID, types, owner's tags | Yes | No need, owners announce them again |
| Type definitions | Yes | No need, plugins register them again |
| User's tags, node properties, flows | Yes | Yes |
| State values | Only outputs that ask for it | Only outputs that ask for it |
| Events and streams | No | No |

Leaving most state values out follows from the second goal. If every value were stored centrally, every change would travel to the server whether anyone needed it or not. The cost is that a query such as "all lamps that are on" cannot be answered from an index. See [question 3](#open-questions).

**Indexes.** ID, type, tag, and owner.

**Live queries.** "All objects of type `lamp` in the living room" is something a client subscribes to. It receives the current matches, then changes as objects appear, change or disappear. Identical queries share one subscription, like outputs do.

**When an owner disconnects.** Its objects are marked offline rather than removed, so a flow or a dashboard that refers to them does not break during a plugin restart. When they are finally removed is still to be decided.

## Subscriptions and fan-out

**From the notes.** Several views of the same output in one browser cause one subscription to the server. When the last one closes, the subscription is cancelled. The same principle applies at every point where data fans out.

| Fan-out point | Many | One |
| --- | --- | --- |
| Client library | Components in one browser tab | Subscription to the hub |
| Hub | Clients | Subscription to the owner |
| Owner | Subscribers of any kind | Reason to produce the data at all |

Several tabs in one browser could share a connection too. That can be added inside the client library later without changing the protocol.

The log example, step by step:

1. A panel shows the `log` output of a function node. The client library has no subscription to it, so it asks the hub.
2. The hub has none either, so it asks the owner, which starts sending log events.
3. A second panel in the same browser opens the same log. The client library adds it locally, and nothing is sent.
4. A second browser opens the same log. The hub adds it, and the owner notices nothing.
5. Panels close. Each client cancels when its last panel closes, the hub cancels when its last client does, and the owner stops sending.

**Proposed rules.**

- **Cancelling waits briefly.** Moving between two pages often closes a panel and opens the same one again. A short delay avoids cancelling and resubscribing.
- **Late joiners are served locally.** In step 3 the client library already knows the current state or recent history and hands it to the new panel. Each fan-out point must therefore keep that data for as long as it is subscribed.
- **Slow receivers do not slow others down.** For state, skip to the latest value. For events, queue up to a limit and then report how many were lost. For streams, let the stream's type decide.

## Network protocol

**From the notes.** A defined protocol towards any kind of client.

**Proposed.**

- WebSocket as the first transport, because browsers and Bun both support it. The protocol does not depend on it.
- JSON messages first, as they are easy to inspect, with binary frames for stream data.
- After subscribing, updates carry a short number instead of the full object ID and output name.
- A version number and credentials in the first message, even if the first implementation accepts everyone.

The message groups needed are: connect, register type, announce or withdraw object, query, subscribe or cancel, publish, call and reply, and open or close stream.

**"Via a central hub, but only where needed"** can be read in two ways: data is sent only when subscribed, or two clients may bypass the hub completely. The first is assumed throughout. The second would mostly benefit audio and video, and needs a decision before the protocol is fixed. See [question 2](#open-questions).

## Plugins

**From the notes.** Plugins are clients running in their own process. They provide types and objects.

**Proposed.** The Core DB is a plugin, but every other plugin needs it in order to register anything, and every query goes through it. Putting it in a separate process would add a hop to all of that. Two ways of hosting are therefore needed, with one plugin API:

- **Own process**, the default. A crash affects only that plugin, which the core restarts.
- **Inside the server process**, for trusted infrastructure such as the Core DB.

A plugin should not be able to tell the difference, so the API is asynchronous in both cases.

A plugin package contains a manifest (name, version, which parts it has), optionally a server part, and optionally a UI part with Vue components.

## Flows

**From the notes.** A flow-based editor in which nodes represent objects. Flows run on a server.

**Proposed.**

- The flow engine and the flow editor are the two parts of one plugin.
- A node either **refers to** an existing object, such as a lamp owned by another plugin, or **is created by** the flow, such as a script node. In the second case the flow engine owns the object. Deleting the first kind of node leaves the lamp alone, and deleting the second removes the object.
- A wire between two nodes in the same engine is handled inside the engine. It reaches the hub only when someone outside subscribes, for instance to show live values in the editor.
- Script nodes run user-written code, so an endless loop in one must not stop the engine. How to isolate them is a design topic of its own.

## User interface

**From the notes.** Nodes have a general look and a general property editor, generated from their inputs and outputs. A node can customise both, for example to show a graph in the flow or a code editor for a script.

**Proposed.**

- The generic look and property editor are always available, so a plugin without any UI code is still usable.
- A plugin supplies custom Vue components **per type**. If several of an object's types have a custom look, the first in its `type` list is used. The property editor instead shows one section per type.
- Custom components receive the object through the client library, so they share subscriptions like everything else.
- Plugins are built separately, so their components must be loaded at runtime while sharing one copy of Vue. This is the least certain part of the UI and should be prototyped early.

## Seeing the running architecture

**From the notes.** A developer can see the actual architecture of what is running, because everything is an object.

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
  core-db/      Object store, indexes, queries
  flow/         Flow engine and editor
  example-lamp/ Small plugin used in tests and as a template
```

Dependencies point one way: plugins use `client`, `ui` and `protocol`. `core` uses `protocol`, and defines the interface that `core-db` implements. Only `apps/server` knows which plugins are installed.

Folders are created when they get content, not up front.

## Plan

Each step ends with something agreed or something that runs.

1. **Object model.** Agree on objects, types, inputs and outputs. Result: `GLOSSARY.md` and the first ADRs.
2. **Core DB.** Agree on its interface, contents, indexes, live queries and persistence. Result: a design document.
3. **Protocol and subscriptions.** Agree on messages, fan-out rules and reconnecting. Result: a design document.
4. **First working slice.** A server, the Core DB, the example lamp plugin in its own process, and a page that lists lamps and switches them. It is finished when a test proves the log example above: two panels in one browser and one in another cause exactly one subscription at the owner, and none after all have closed.
5. **Architecture view.** A page showing clients, plugins, objects and live subscriptions. It comes early because it is the core of the vision and helps debug everything after it.
6. **Flow engine**, then **flow editor** with the generic node look and property editor.
7. **Custom node UI**, with a graph node and a script node as the first two examples.

## Open questions

In the order they block progress.

| # | Question | Blocks step | Suggested answer |
| --- | --- | --- | --- |
| 1 | What is the first real use, and at what scale (objects, clients, updates per second)? | 1 | None, this is the owner's call. The examples suggest home automation. |
| 2 | May two clients exchange data directly, bypassing the hub? | 1, 3 | Not at first. Leave room for it in the protocol, for audio and video. |
| 3 | Does the Core DB hold all state values, or only those that ask for it? | 2 | Only those that ask for it. |
| 4 | May trusted plugins run inside the server process? | 2 | Yes, with the same API. |
| 5 | How are conflicts between type names, and between input or output names, handled? | 1 | Prefix type names with the plugin, except for a small shared set such as `device`. Refuse an object whose types conflict. |
| 6 | When is an offline object removed? | 2 | When its owner withdraws it or a user deletes it. |
| 7 | Will there be clients not written in TypeScript, such as microcontrollers? | 3 | Assume yes, and keep the protocol simple enough to implement by hand. |
| 8 | Who may connect, and what may they do? | 3 | Start on a trusted network with a token per client. Design permissions before any wider use. |
| 9 | Do flow edits take effect immediately or on an explicit deploy? | 6 | Explicit deploy. |
| 10 | Will there be more than one server? | 3 | One for now. |
