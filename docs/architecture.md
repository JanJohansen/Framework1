# Framework1: starting document

Status: draft, 2026-12-23. Nothing here is implemented.

This document structures the ideas behind Framework1 so they can be decided one at a time. Each section separates what comes **from the project owner** (the original ideas in [JJ_Scratchpad.md](../JJ_Scratchpad.md) and later answers) from what is **proposed** to fill a gap. Proposals are suggestions until agreed. Agreed terms are defined in [GLOSSARY.md](../GLOSSARY.md), and decisions that are hard to reverse are recorded in [docs/adr/](adr/).

## Vision

Framework1, or **F1** for short, is a plugin-based framework in which everything that runs is represented by a live, typed object: a lamp, a script in a flow, a plugin. Clients find each other's objects through a central registry and exchange data through a central hub.

Three goals drive the design:

1. **The running architecture is visible.** A developer can open the system and see what is actually running and how it is connected, not a diagram someone drew.
2. **Data moves only when someone needs it.** Clients receive only what they subscribe to, and everything is sent only once per hop however many subscribers there are. Owners send their slow values to the server always, and fast values, events and streams only when there is a subscriber.
3. **Plugins are developed independently.** A plugin author needs the public packages and nothing else.

## Fixed so far

- TypeScript everywhere, in one monorepo.
- Bun on the backend, Vue on the frontend.
- A small core that loads nearly everything else as plugins, and never depends on one.
- The Core DB, a live key-object store with indexing, is a fixed part of F1 with an interface of its own. It is not a plugin.
- The Core DB is designed in detail before anything is built on top of it.
- Clients hold only the latest value of each state they subscribe to.
- The value of a state is always sent to the server, unless the owner marks it `onDemand: true` because it changes very often ([ADR 0001](adr/0001-values-are-sent-unless-on-demand.md)).
- Objects marked `persist: true` are saved in SQLite by the Core DB. The provider of the object sets the mark, not the user.
- What a user has set is saved before the user gets a confirmation. A crash may lose up to a minute of everything else.
- A query filters on ID, type, tag, owner, and online or offline, but not on values. It returns basic information about objects.
- The operations are `get`, `subscribe`, `set`, `patch`, `emit` and `call`. Object types, value types and indexes are objects themselves.
- The Core DB normally runs inside the server process, but can be moved to its own process without changing its interface.
- The Core DB can record the history of selected states and events. Configurable policies decide how recordings are compacted and deleted as they age.
- A subscription can ask for history, by time or by number of entries.
- Type names contain a version, and a plugin's own types start with its name: `hue.lamp@1`.
- A client can be anything that implements the protocol: a browser, a background program, or a device such as an ESP32.
- As much as possible is a plugin, including the flow editor and the Explorer. A plugin can be developed and tested completely on its own.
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
|   output         |    |                           |    |   sends what is  |
+------------------+    | Core DB                   |    |   needed         |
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
- **ID.** Agreed: the name of the owner, `/`, and any text the owner chooses, which can be a UID. It is unique within one installation and stays the same after a restart. The owner can be found from the ID even before it has started. Only the hub looks inside an ID, and everyone else treats it as one text. The cost is that an object cannot move to another owner and keep its ID. The text can contain more slashes, so a gateway to another installation could later offer `gateway/hue/lamp-3`.
- **Location.** This could mean two things, and they should stay separate:
  - *Where it is physically*, such as a room. Start with tags. Add a place hierarchy (house, floor, room) only when a feature needs it.
  - *Where it runs*, meaning host and process. This belongs to the owning client, so it can be looked up instead of repeated on every object.
- **Tags from two sources.** A plugin announces a lamp, then a user tags it "living room". When the plugin restarts and announces the lamp again, the user's tag must survive. Tags set by the owner and tags set by users therefore need to be stored separately and merged on read.

### Configuration

**From the project owner.**

- The configuration of an object is shown in its `config` section. It is set by users and rarely changes.
- A type describes the configuration fields with the same value types as ports, including default values.
- The Core DB stores only what a user has changed. A better default in a new version then reaches everyone who has not changed the field.
- **The owner gets the configuration before it announces the object**, because it needs it to create the object. Later changes arrive as patches.
- **Only the owner can judge whether a value is right.** The Core DB stores it without checking. An address, for example, is just a text to the Core DB.
- **A text can be marked `secret: true`**, such as an access token. Others only see whether it is set, and it never appears in logs or history.
- A user can enable a field as an input. It then works like a state input, in a section of its own. While it is linked, the incoming value applies, and the last one is kept if the source goes offline. The stored value is not touched, and applies again when the link is removed.

**Proposed, being discussed.**

- **When a client connects, the reply contains everything saved under its name:** its persistent objects, and the configuration of its other objects, even though those do not exist yet. A plugin also gets the configuration of its own plugin object, such as the address and the token it needs to start.
- **A secret is sent to the owner of the object, and for a plugin object to that plugin.** F1 owns the plugin objects, so the first rule alone would keep the token from the plugin that needs it.
- **Simple checks are made in two places, from the type definition.** The property editor helps the user while typing, and the SDK checks again for the owner, so a plugin author does not have to write checks for ranges and choices.
- **Every object can have `problems`**, a list from the owner of what is wrong and where, such as "No answer from 10.0.0.5" at `config.address`. The value stays, so that the user can correct it.

## Types

**From the project owner.** Plugins and clients register types so the rest of the system knows them. A type name contains a version, so that different iterations of a type can be told apart: `lamp@1`. A type that belongs to a plugin starts with the plugin's name and a dot: `hue.lamp@1`. A small set of types without a prefix is shared by everyone. The version is a whole number that goes up only when a change would break existing users of the type. Searching for `lamp` finds every version, and `lamp@1` only that one. An object can list both `lamp@1` and `lamp@2`, so that older clients still work. Type information should help both the programmer and the user of the flow editor.

**When two types on one object have a port with the same name**, the object gets one shared port if the definitions are identical. If they differ, the object is refused with a clear error. The author can avoid this by giving the ports different names, such as `lampOn` and `speakerOn`.

**Proposed.**

- **From the project owner: a type is an object too.** `lamp@1` is an object with the type `type@1`, and a lamp refers to it by name. No separate operation is needed to register a type, and the Explorer can show them all. The ports are under `definition`, since the type itself has no ports. Type objects are persistent, so that a lamp can be understood while its plugin is offline.
- **A type describes ports.**
- **An object may add its own ports.** A script needs this, since every script can have different ones.
- **`type` is an ordered list, not a hierarchy.** An object with `["device@1", "lamp@1"]` has the ports of both. The order matters only for the UI (see [User interface](#user-interface)).
- **Definitions are readable at runtime.** The generic property editor and the flow editor need to know the form of each value, which TypeScript types alone cannot tell them. See [Value types](#value-types).

## Ports

**From the project owner.** An object's inputs and outputs are its ports. Each port has a port type (state, event, call or stream) and carries data of a value type.

In code, an object's call inputs are found in `calls` and its call outputs in `callOuts`. Both are named from the object's own point of view: calls are made **to** it, and call-outs are made **from** it.

| Port type | As an output | As an input | A new subscriber receives |
| --- | --- | --- | --- |
| State | The actual value, published by the owner | The requested value, which others ask the owner to apply | The current value |
| Event | Something happened, with data if needed | None, see [Events and calls](#events-and-calls) | Nothing earlier, unless [history](#history) is requested |
| Call | A call-out: the object calls another object | A call: others call this object | Not applicable |
| Stream | Continuous data the object delivers | Continuous data the object receives | Data from now on |

![Table of port types. State, stream and call have inputs and outputs. Event has only outputs.](images/ports.svg)

State and events often describe the same thing from two sides. A tape deck has the events started, paused and stopped, while its state is stopped, starting, playing or stopping.

Two consequences to be aware of:

- **A lamp has `on` twice.** The input is what someone asked for and the output is what the lamp reports. They differ while the lamp is switching, or when it is unplugged.
- **An event has no current value.** A log panel that only subscribes opens empty and stays empty until the next line arrives. Earlier lines have to come from the [history](#history).

### Linking ports

**From the project owner.** A link goes from an output to an input. There are five combinations:

![The five possible links, each with a short explanation](images/links.svg)

| Output | Input | What happens |
| --- | --- | --- |
| State | State | The input follows the output. It gets the current value at once, and then each new value. |
| Event | State | The event sets the input once, and the input keeps the value as its state. |
| Event | Call | The event makes the call. Its data becomes the arguments, and the result is discarded. |
| Call-out | Call | The call-out makes the call and gets the result. It is linked to exactly one call. |
| Stream | Stream | The input receives each value. The source runs only while it has a receiver. |

### Events and calls

Events and calls are different as outputs, but only calls are inputs ([ADR 0002](adr/0002-calls-are-the-only-way-to-receive-events.md)). What differs is who decides where it goes, and what it means if nobody is there:

| | Event output | Call-out |
| --- | --- | --- |
| Who chooses the receiver | The receivers, by linking to it | The object that makes the call |
| Number of receivers | None, one or many | Exactly one |
| Nobody there | Normal | An error |
| Examples | A doorbell is pressed | A door is told to unlock |

An object that receives something cannot tell, and need not know, whether an event or a call-out caused it. There are therefore three port types for inputs (state, call, stream) and four for outputs (state, event, call-out, stream).

### Value types

**From the project owner.** A value type has a `type` that gives its name and version, just like an object type. The framework defines the standard ones, and plugins can add their own. A value type can have options, such as a range for a number, a list of choices for an enum, and a default value. Objects and ports have an optional description, which the UI shows. It should be filled in whenever possible.

Every port type needs value types: a state has one for its value, an event for its data, a stream for its content, and a call has one for its arguments and one for its result. Two ports can be linked when their value types match.

**From the project owner.** `valueType` is a name, or a name with options:

```ts
outputs: {
  on: { portType: "state", valueType: "boolean@1", description: "Whether the lamp gives light" },
  brightness: { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" } },
  mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "auto", name: "Automatic" }, { value: "manual", name: "Manual" }] } },
}
```

| Value type | Options |
| --- | --- |
| `boolean@1` | |
| `number@1` | `min`, `max`, `step`, `unit` |
| `string@1` | `maxLength`, `multiline` |
| `enum@1` | `choices`, each with a value, and optionally a name and a description |
| `date@1`, `time@1`, `date-time@1` | `min`, `max` |
| `duration@1` | `min`, `max` |
| `list@1` | `items`, `maxItems` |
| `record@1` | `fields`, each with a value type of its own |
| `audio@1` | The formats the source offers, such as sample rate and channels. For streams |
| `video@1` | The formats the source offers, such as resolutions and frame rate. For streams |
| `bytes@1` | `format`. For streams of any other kind |

When a source offers several formats, the receiver chooses one when it opens the stream. The details belong to step 3.

- **A default value is allowed for configuration, inputs and arguments, but not for outputs.** An output with a default would look like a real measurement.
- **The owner checks the values it receives.** See [Configuration](#configuration).
- **The format is our own instead of JSON Schema**, which was the earlier proposal. JSON Schema has no units and no names for choices, and it can be generated from this format if another tool needs it.

`json@1` is for plain data whose form is not known in advance, such as the reply of a web service or a message from MQTT. It can only be linked to another `json@1`.

A plugin gives a value type a name of its own when it is used in many places: `climate.temperature@1`, based on `number@1` with the unit °C.

### Base types

**From the project owner.** Every object can have these fields, whatever its type: `id`, `type`, `name`, `description`, `tags`, `userTags`, `owner`, `online`, `persist`, `problems`, `config`, `inputs`, `outputs`, `calls` and `callOuts`.

F1 itself defines only the types that it needs to work. More can be added later:

| Type | Represents |
| --- | --- |
| `type@1` | An object type |
| `value-type@1` | A value type |
| `index@1` | An index object |
| `client@1` | A connected program or device, with its version and computer. F1 itself is one of them |
| `plugin@1` | An installed plugin: its configuration, whether it is running, and calls to start and stop it |

## Core DB

**From the project owner.** A live key-object store with indexing that collects node data. It is a fixed part of F1 in `packages/core-db`, because F1 must start it before any plugin and nothing works without it. It can be separated later if there is a reason.

The core handles connections, message routing and fan-out. The Core DB stores objects and types, and answers queries.

| Data | Kept in the Core DB? | Survives a server restart? |
| --- | --- | --- |
| Objects: ID, types, owner's tags, ports | Yes | If persistent. Otherwise owners announce them again |
| Types | Yes | Yes, as persistent objects |
| User's tags and configuration | Yes, stored separately but shown on the object | Yes, for every object |
| Latest value of a state | Yes | If the object is persistent |
| Latest value of an on-demand state | No, the hub holds it while someone subscribes | No |
| [History](#history) of a recorded state or event | Yes, up to a limit | Yes |
| Stream data | No | No |

The value of an offline object is kept but marked as possibly outdated.

**From the project owner. What a query can express:**

- It can filter on ID, type, tag, owner, and online or offline.
- It cannot filter on values for now. For "all lamps that are on", a client subscribes to `on` for all lamps and picks the right ones itself. If a larger system needs it, this can be added as an optional condition.
- All conditions must be true, but each condition can list several values, such as "room is kitchen or living room". A tag has an array of strings, just like the types, and any string in it can match.
- General "or", "not" and sorting are left out. The client sorts the results itself.

**Live queries.** "All objects of type `lamp` in the living room" is something a client subscribes to. It receives the current matches, then changes as objects appear, change or disappear. Identical queries share one subscription, like outputs do.

**From the project owner. A query delivers basic information about each object:** ID, types, name, tags, user's tags, owner and whether it is online. Ports, values, configuration and descriptions are subscribed to separately, and the client library can do that for all matches in one message.

**From the project owner. When an owner disconnects**, its objects are marked offline.

- A persistent object stays until its owner withdraws it or a user deletes it. Being missing when the owner reconnects never removes it. The Explorer can list such objects for cleaning up.
- An object that is not persistent is removed after five minutes offline.

### Interface

**From the project owner.** The same operations for every client. The client does not see whether the hub or the Core DB answers.

| Operation | What it does |
| --- | --- |
| `get` | Reads an object or an index once |
| `subscribe` | The same, and then every change until cancelled |
| `set` | Creates an object, or replaces the owner's parts of it in one step. For the owner, typically when it starts |
| `patch` | Changes only what it contains. `null` removes a property, or the whole object |
| `emit` | Sends an event |
| `call` | Asks an object to do something, and returns the result |

- **`emit` is not a patch.** Patches may be combined into the latest value when a receiver is slow. Two presses of a doorbell must stay two.
- **`emit` is for the owner, and for a developer** who wants to test. The event says who sent it.
- **`call` covers call-outs too.** When an object uses its own call-out, the hub follows the link to the call at the other end.
- **A patch replaces a whole array**, and `null` can never be a value.

**From the project owner. The part of the object decides who may change it and what happens:**

| Part | Changed by | What happens |
| --- | --- | --- |
| `type`, `tags`, `outputs` | The owner | Stored, and sent to subscribers |
| `inputs` | Anyone | Passed on to the owner, who decides |
| `config`, `userTags` | Users | Saved before the reply. Kept when the owner announces the object again. Queries search both `tags` and `userTags` |

General rules for access are a later discussion.

**From the project owner. Indexes are objects.** Each open query is an index object with a name made from its conditions, such as `IDX:type=lamp@1`. It has one property for each match, named after the ID and containing the basic information.

- A new match is a patch that adds a property, and a lost match sets it to `null`. Objects and queries therefore use the same messages.
- Identical queries get the same name, and share a subscription.
- An index object exists only while it is used, and is not found by other queries.
- `IDX:?` lists all index objects that exist, for the Explorer and for debugging.
- Programmers write `{ type: "lamp@1" }`, and the client library makes the name.

**From the project owner. A type is removed when nobody needs it:** its plugin is not installed, and no object or other type uses it. This is checked at start and when a plugin is updated or removed, not when F1 closes, since a crash would skip it.

**From the project owner. The client library applies each patch to one reactive object**, so the UI in Vue updates by itself.

**From the project owner. A linked input follows its output.** The link can exist before the object does. When the lamp is announced, its input gets the current value of the output it is linked to, so it does not matter who starts first.

- Without a link, an input cannot be set and a call cannot be made while the owner is offline or the object does not exist. That is an error.
- Subscribing to an object that does not exist yet is not an error. The subscriber gets the object when it appears.

**From the project owner. Type names and object IDs are kept apart.** The object that describes the type `lamp@1` has the ID `type/lamp@1`, and value types are found under `value-type/`. F1 owns them, so they can remain when a plugin is gone.

| | Example |
| --- | --- |
| Type name, used in the `type` of an object | `lamp@1` |
| ID of the object that describes the type | `type/lamp@1` |
| ID of one lamp | `hue/lamp-3` |
| All lamps, an index object | `IDX:type=lamp@1` |

**From the project owner. An address is an ID, a slash and a path:** `hue/lamp-3/outputs.on`. What follows the last slash is the path.

**Proposed, being discussed.**

- **An ID alone is also an address**, for the whole object. If the text after the last slash begins with a part that every object can have, such as `outputs` or `config`, it is a path. Otherwise it belongs to the ID. F1 refuses an ID that ends in such a name.
- **On an index object, the path applies to every match:** `IDX:type=lamp@1/outputs.on`. A slash inside a tag value is encoded.
- **`IDX:type=?` and `IDX:tags.room=?`** list the values that exist, such as all rooms.

#### How the cost grows

With hash-based indexes. Nothing depends directly on the total number of objects.

| Operation | Cost | Where |
| --- | --- | --- |
| `get` an object | O(d) | d: depth of the path |
| `get` or `subscribe` to a query | O(c) | c: objects that meet the rarest condition. If someone has it open already, only the number of matches |
| `patch` a value | O(d + s) | s: subscribers |
| `patch` types or tags | O(t + q + s) | t: types and tags of the object. q: queries registered under them |
| `set` or remove an object | O(t + q + s) | |
| `emit` | O(s) | |
| `call` | O(1) | |
| An owner goes offline | O(n × (t + q)) | n: objects of that owner |
| Read history | O(log h + r) | h: entries saved. r: entries returned |

The index needs memory for the types and tags of every object, O(objects × t). The worst cases are a query whose rarest condition is still common, such as all lamps, and many different queries registered under the same condition. The [measurements](research/core-db-performance.md) agree: a change took no longer with 100,000 objects than with 1,000.

### Persistence

**From the project owner.**

- The Core DB saves objects marked `persist: true` in SQLite.
- The mark is set by the provider of the object. It is meant for objects that must be recreated at start because nobody else would do it, together with their configuration: flows, their nodes, and plugins.
- Devices from Home Assistant are normally not persistent, because the plugin announces them again after a restart.
- What a user has set must not be lost, so it is saved before the user gets a confirmation. For everything else, a crash may lose up to a minute.

The two are told apart by [the part of the object](#interface) that is changed.

- **A saved object exists before its owner does.** After a server restart it is present but offline until its owner connects.
- **What a user sets on an object is saved by ID, whether or not the object is persistent.** A lamp from Home Assistant is then not recreated by the Core DB, but gets its user's tags back as soon as it is announced.
- **History is saved in SQLite too, but in a separate file**, because it grows far larger and is written far more often.

### On-demand values

**From the project owner.** The producer of an object decides. Normally it always sends the value of a state, and the Core DB holds the latest one. If a value changes very often, the producer marks the state `onDemand: true`, and it is sent only while someone subscribes ([ADR 0001](adr/0001-values-are-sent-unless-on-demand.md)). Events have no value and are always on demand.

```ts
outputs: {
  on: { value: false },
  power: { onDemand: true },
}
```

A producer cannot always foresee how often a value will change. The hub counts updates per output, so the architecture view can point out a state that should be marked.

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

**From the project owner.** The Core DB is the foundation of everything else, so its performance is designed and measured before it is built, and followed while features are added.

**Targets**, on one ordinary computer:

| | Target |
| --- | --- |
| Objects | 100,000 |
| Different open queries | 1,000 |
| Changes to objects and values | 10,000 per second |
| Answering a new query with up to 1,000 matches | Within 10 ms |
| From a change to the affected queries | Within 10 ms |

**A benchmark follows the trend.** It is written together with the first version of the Core DB and measures it against these targets.

**Proposed.**

- The benchmark is run when a feature of the Core DB is finished, and each result is saved in the repo with the date, the commit and the computer. Results are only compared when they come from the same computer.
- **Every query is registered under its rarest condition.** For "lamps in the kitchen", that is probably the kitchen. A change then only needs to be checked against the queries registered under something the object has. The [prototype](research/core-db-performance.md) compared three designs, and this was the fastest in every case.
- Queries are answered from memory. SQLite is used only for saving, and for history.
- **History is saved on a thread of its own.** On the same thread, it blocked live updates for up to 80 ms at a time, even in small batches.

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
- A plugin server, which runs in its own process as a client
- Node definitions for flows
- UI for nodes and for objects

All of it is optional, and more can be added later.

### Where a plugin runs

Every plugin runs in a process of its own. A crash affects only that plugin, which the core restarts.

**From the project owner.** The Core DB is not a plugin but a part of F1, and normally runs inside the server process. Every query goes through it, so a separate process would add a hop to all of them. It must still be possible to move it to its own process if it causes trouble. Its interface is therefore asynchronous, exchanges only plain data and hides how the two are connected.

F1 starts the Core DB first and then loads the plugins. The plugins to start, and their configuration, are persistent objects owned by F1, so that a stopped plugin is still visible.

### What a plugin contains

**From the project owner.** A plugin can have any of these parts:

| Part | Contains | Runs in |
| --- | --- | --- |
| Types | Definitions of object types and value types | Nowhere, it is only data |
| Plugin server | Code that connects as a client and owns objects | A process of its own |
| Nodes | Code for each node in a flow. The server side belongs here | The flow engine |
| Node UI | What a node shows in its slots, and any code that runs in the browser for that node | The browser |
| Object UI | The view of an object, mostly for its configuration | The browser |

**The node UI** fills slots in a standard node. A plugin can change what a node looks like without building one from scratch.

**The object UI** is used by the property editor, which belongs to the Explorer and is also shown in the flow editor. It belongs to the object and not to the flow, so an object that is in no flow can still be viewed and configured.

**Proposed.** A manifest gives the plugin's name and version and says which parts it has.

### When one plugin builds on another

**From the project owner.** The flow plugin offers slots inside a node, and other plugins fill them. The property editor does the same: the object UI decides where its parts go. Plugins should use Vue's own slots for this, through an SDK that is generic.

A plugin that others can build on therefore publishes a small **plugin SDK** next to itself. It contains only what others need to know: names, types and helpers. Other plugins depend on the plugin SDK, never on the plugin.

| Package | Depends on |
| --- | --- |
| Flow SDK, Explorer SDK | Framework SDK |
| Explorer | Framework SDK, Explorer SDK |
| Flow plugin | Framework SDK, flow SDK, Explorer SDK |
| Home Assistant plugin | Framework SDK, flow SDK, Explorer SDK |

**How the UI meets.** A [prototype](research/slots-across-plugins.md) shows that this works, even when each plugin is built separately with its own version of Vue:

1. The flow SDK defines a **template with slots**: a component with a name and a version, `flow.node@1`, and named slots such as `title`, `body` and `footer`. The template in the SDK is almost empty.
2. The Home Assistant plugin writes one normal Vue component for its lamp. It uses the template and fills the slots it wants. It registers the component with F1: "for `flow.node@1` and the type `home-assistant.light@1`, use this".
3. The flow editor provides the real template, with borders, ports and default content.
4. F1 only connects the names. It does not know what a node is.

```vue
<NodeTemplate>
  <template #title="{ selected }">{{ object.name }}</template>
  <template #body><LampSwitch :object="object" /></template>
</NodeTemplate>
```

**From the project owner. A node decides for each slot what happens to it:**

| The plugin | Result | Example |
| --- | --- | --- |
| Leaves the slot out | The default of the flow editor is shown | Only `body` is filled, with a button. Heading, inputs and outputs stay, and the button is below them |
| Fills the slot | The content of the plugin is shown | A heading with an icon |
| Fills the slot with nothing | The part is removed | An empty `title` gives a node without a heading |
| Fills the slot `node`, which is around all the others | Everything is replaced | Only one big button, or one large text |

A node that removes or replaces its inputs and outputs decides itself where to place the ports that should still be visible, since a link needs a port to attach to.

All of this has been tried and works. The third row needs help from the SDK: a plain Vue slot that is filled with nothing shows its default again. The framework SDK therefore contains a small component for the parts of a template, which every template must use.

What follows from this ([ADR 0003](adr/0003-plugins-extend-ui-with-vue-slots.md)):

- **A missing plugin does no harm.** Without the flow plugin, nobody asks for the component, and the Home Assistant plugin still works.
- **The flow editor can be replaced.** Another one can provide the same template, and existing node UI works in it.
- **They can be tested apart.** The flow SDK can include a simple test template.
- **Plugins share the page's copy of Vue**, because F1 compiles them. Mixing two copies directly makes values on the screen silently stop updating. A plugin that F1 cannot compile runs in a [fallback](#developing-and-deploying-plugins-separately) that keeps the two copies apart.
- **There is a real cost.** A template is a promise to other developers. Changing its slots means a new version, and the flow editor may have to support both for a while.

**Where common parts go** follows one rule: a common part belongs to whoever owns the concept.

| Common part | Belongs in |
| --- | --- |
| Connecting, objects, types, subscriptions, and the function that defines a template | Framework SDK |
| Slots of a node, server code of a node | Flow SDK |
| Slots and fields of the property editor, used by the object UI | Explorer SDK |

**The property editor is a part of the Explorer**, not a plugin of its own. The flow editor shows the same property editor for the selected node, through the Explorer SDK. If the Explorer is not installed, the flow editor still works, but its nodes cannot be configured there. The two are therefore installed together by default.

### Developing and deploying plugins separately

**From the project owner.** Plugins must be both developed and deployed separately.

**Developing.** Two ways are supported:

| | Only the plugin | With all of F1 |
| --- | --- | --- |
| Where the plugin is | In a repo of its own | In a copy of the F1 repo, under `plugins/` |
| The SDKs | Installed as normal packages | The source code in the same repo |
| F1 itself | One that is already running, on the same computer or elsewhere in the home | Started from the source code with `bun start` |
| Suits | Someone who only makes a plugin | Work on F1, or on a plugin and an SDK at the same time |

In the first way, the plugin server is a client like any other, and the UI comes from the plugin's own Vite server and updates while it is edited. The UI part has been [tried and works](research/slots-across-plugins.md). While a plugin is being developed, it takes the place of the installed version with the same name.

The source code of a plugin is the same in both ways, so a plugin can be moved from one to the other.

**Deploying.**

- Every plugin has its own version and is released when it is ready, independently of F1 and of other plugins.
- A finished plugin is one package with its manifest, its plugin server, the source code and a finished build of its UI, and **its own dependencies**. It can use any npm package it needs, and two plugins can use different versions of the same one. The only exceptions are the core, which a plugin never contains, and Vue, which the page provides unless the plugin runs in the fallback.
- The manifest says what the plugin needs: the protocol version, the templates it uses, and the version of Vue it was built with. F1 checks this before it starts the plugin, and says clearly what is wrong if something does not fit.
- Installing, updating or removing a plugin starts or stops only that plugin server. Open pages can load the UI of a new plugin at once. After an update, an open page keeps the old UI until it is reloaded, so it should tell the user.

**F1 compiles the UI of a plugin when the plugin is installed, and again when F1 is updated** ([ADR 0003](adr/0003-plugins-extend-ui-with-vue-slots.md)). The plugin contains the source code of its UI, and F1 builds it with its own version of Vue. This has been [tried and works](research/slots-across-plugins.md#compiling-at-installation).

- The compiler and the running Vue always have the same version, which removes the case that Vue makes no promises about.
- A plugin can no longer bring its own Vue by mistake, because F1 controls the build.
- When F1 gets a new version of Vue, it builds all plugins again. It can also do this as a test before the upgrade, and list the plugins that would fail.
- F1 notices before the plugin starts if it needs something that the Vue in F1 does not have.

F1 must contain the build tools for this, and everyone who installs a plugin can read its source code.

**A plugin also contains a finished build, as a fallback.** An update of F1 then does not have to wait until all plugins have been updated. The finished build contains the Vue that the plugin was written for. F1 uses it when it cannot compile the plugin itself. This has been [tried and works](research/slots-across-plugins.md#fallback-with-the-plugins-own-vue), and the plugin's source code is the same in both cases.

1. When F1 or a plugin is updated, F1 compiles the UI of the plugin with its own Vue.
2. If that fails, or if a function is missing, F1 uses the finished build in the plugin.
3. The Explorer shows which plugins run in the fallback, so that the user knows they need an update.

How the fallback can fill slots: the plugin's own Vue creates finished HTML elements, such as a button. F1 draws the node and leaves empty places for the slots, and the plugin puts its elements there. The two versions of Vue never use each other's internals. Only plain data, functions and HTML elements cross the border.

- A finished build is better than letting F1 build with an old Vue, because old build tools may not work in a future F1.
- The SDK makes the finished build when the developer packages the plugin, so it is no extra work.
- F1 cannot detect every problem. A plugin that compiles but behaves wrongly must be switched to the fallback by the user.
- Sharing data through Vue's `provide` and `inject` does not work across the border. The SDK must offer another way for what plugins need, such as F1's own objects.

**The plugin server does not have this problem**, since it runs in its own process with its own packages. It depends only on the protocol. For the same reason as above, F1 must keep supporting older versions of the protocol and of the templates for some time.

**Proposed.** Libraries used in the UI are built into the plugin's UI. Libraries used by the plugin server are installed in the plugin's own folder. Some npm packages contain code for one operating system only, so installing must happen on the computer where the plugin runs.

What must stay stable for this to work is therefore small: the protocol, the framework SDK, and the names and versions of types and templates.

### The Explorer

**From the project owner.** A plugin that lets a developer or an administrator browse every object in the Core DB, using the object UI of each. It is a tool for the whole system, not only for flows.

**Proposed.** The [architecture view](#seeing-the-running-architecture) can be a part of it, since both show the objects that exist and how they are related.

## Flows

**From the project owner.** A flow-based editor in which nodes represent objects. Flows run on a server.

**Proposed.**

- The flow engine and the flow editor belong to one plugin: the engine is its plugin server, and the editor is its UI.
- Agreed: a node that shows an object from another plugin has no object of its own. The flow, which is persistent, stores the ID of the object, its types, and the position and links of the node. If the object is missing, the node can still be drawn, marked as missing. Nodes that exist only in the flow have a persistent object.
- A node either **refers to** an existing object, such as a lamp owned by another plugin, or **is created by** the flow, such as a script node. In the second case the flow engine owns the object. Deleting the first kind of node leaves the lamp alone, and deleting the second removes the object.
- A link between two nodes in the same engine is handled inside the engine. It reaches the hub only when someone outside subscribes, for instance to show live values in the editor.
- Script nodes run user-written code, so an endless loop in one must not stop the engine. How to isolate them is a design topic of its own.

### Look of the flow editor

**From the project owner.** Early drawings, meant as inspiration for when the editor is designed. Inputs are on the left side of a node and outputs on the right.

| Before linking | While a link is drawn | Linked |
| --- | --- | --- |
| ![Unlinked ports are outlines](images/symbols-not-linked.svg) | ![Inputs that can accept the link light up, and the others are dimmed](images/symbols-drawing.svg) | ![Linked ports are filled and take the colour of the link](images/symbols-linked.svg) |

What the drawings show:

- **Each port type has a colour and a shape:** state is a blue circle, event a yellow diamond, call a purple square, and stream a green upright bar.
- **Each link has a line style:** state is solid, event dashed, call double, and stream thick. The link and its input take the colour of the output.
- **An input with a tip on its left side accepts events.** That is every call input and a normal state input.
- **An empty port is an outline, and a linked port is filled.**
- **While a link is drawn**, the inputs that can accept it light up, and the others are dimmed.
- **A "combining" state input** has no tip and does not accept events. What it does is not yet described. See [question 2](#open-questions).

## User interface

**From the project owner.** Nodes have a general look and a general property editor, generated from their inputs and outputs. A plugin can customise both, for example to show a graph in the flow or a code editor for a script. See [What a plugin contains](#what-a-plugin-contains).

**Proposed.**

- The generic look and property editor are always available, so a plugin without any UI code is still usable.
- A plugin supplies custom Vue components **per type**. If several of an object's types have a custom look, the first in its `type` list is used. The property editor instead shows one section per type.
- Custom components receive the object through the client library, so they share subscriptions like everything else.
- Plugins are built separately, so their components must be loaded at runtime, and they may be built with different versions of Vue. This is the least certain part of the UI and is [investigated first](investigations.md#1-vue-versions-across-plugins).

## Seeing the running architecture

**From the project owner.** A developer can see the actual architecture of what is running, because everything is an object.

**Proposed.**

- Clients, plugins and flows are announced as objects with their own types. The settings of a plugin are the configuration of its object, and are changed in the property editor like any other. The architecture view is then an ordinary client with no special access.
- Subscriptions are **not** objects. Watching them would create more subscriptions, which would themselves have to be shown. The hub instead offers a call that lists them, and a counter of messages and bytes per connection.

## Monorepo

**From the project owner.**

- There is one thing to start, not several.
- Shared libraries are in `packages/`.
- Plugins are developed independently and build on an SDK provided by Framework1. What the SDK contains is a discussion of its own.
- The flow plugin is a plugin like any other, not a part of Framework1.
- The first real plugin connects to the Home Assistant server that is already running, and exposes its more than 200 entities as objects. It only reads at first. Writing is turned on with a setting on the object that represents the plugin.
- Tests are in a `test` folder next to the `source` folder.
- A plugin's tests can run alone. The tests of all plugins are run only when something shared has changed.

### Proposed folders

```
package.json      `bun start` starts everything
apps/
  server/         The Framework1 server: starts the core and the plugins, and serves the web page
  web/            The web page: almost empty, and filled by the UI of plugins
packages/
  protocol/       Messages between clients and the hub
  core/           Plugin loading, hub, fan-out
  core-db/        Object store, indexes, queries, history
  sdk/            The framework SDK: what every plugin needs
plugins/
  flow/           Flow engine and flow editor
    sdk/          The flow SDK: what other plugins need to provide nodes
  explorer/       Browse all objects, and configure them in the property editor
    sdk/          The Explorer SDK: what other plugins need to provide object UI
  home-assistant/ Everything in Home Assistant as objects
```

`server` and `web` are separate folders because one runs in Bun and the other in the browser, but they are started together. During development, the server also starts Vite, which updates the page while the code is being edited. In daily use, the server serves the finished page itself, and Vite is not running.

A plugin with every part looks like this. A plugin leaves out the folders it does not need.

```
plugins/home-assistant/
  package.json
  source/
    types/          Object types and value types
    plugin-server/  Connects as a client and owns objects
    nodes/          Server code for each node
    ui/
      node/         Fills the slots of a node
      object/       View and configuration of an object
  test/
```

Folders are created when they get content, not up front.

### Proposed rules

- **A plugin depends only on SDKs:** the framework SDK, and the plugin SDKs of plugins it wants to work with. It never depends on the core or on another plugin itself. A plugin in this repo therefore has no advantage over one that is developed elsewhere.
- **A common part belongs to whoever owns the concept.** See [When one plugin builds on another](#when-one-plugin-builds-on-another).
- **The core never depends on a plugin.** Only `apps/server` knows which plugins are installed.
- **The framework SDK includes a small hub for tests**, so a plugin can be tested without the rest of the system.

### Workspaces

The monorepo is one repo with many packages. Workspaces are the feature in Bun that makes those packages work together, so no extra tool is needed. The main `package.json` lists the folders that contain packages:

```json
{ "workspaces": ["apps/*", "packages/*", "plugins/*", "plugins/*/sdk"] }
```

After one `bun install`, the packages can use each other by name, and a change in one is seen by the others at once, without publishing anything. Each package still has its own `package.json` with its own version and dependencies.

A trial with Bun 1.4.2 showed:

- A package can import only packages it has listed as dependencies, and only their public entry point. This enforces the rules above.
- A plugin can depend on the SDK of the flow plugin without being able to import the flow plugin itself.
- `bun test` in a plugin's folder runs only that plugin's tests.
- `bun run --filter '...@f1/sdk' test` runs the tests of everything that depends on the SDK. This is what to run when something shared has changed.
- `bun test --changed` is not enough for that. When a shared package changed, it did not run the tests of the plugin that used it.

### Package names

The name of a package is what other code writes to import it. The part before the slash is a scope that shows who made it.

| Folder | Package name | Used like this |
| --- | --- | --- |
| `packages/sdk` | `@f1/sdk` | `import { defineType } from "@f1/sdk"` |
| `packages/protocol` | `@f1/protocol` | Used by the core and the framework SDK |
| `plugins/flow` | `@f1/flow` | Listed as an installed plugin |
| `plugins/explorer/sdk` | `@f1/explorer-sdk` | `import { PropertyEditor } from "@f1/explorer-sdk"` |
| `plugins/flow/sdk` | `@f1/flow-sdk` | `import { NodeTemplate } from "@f1/flow-sdk"` |
| Someone else's plugin | `@acme/hue` | Installed from outside this repo |

The function `defineType` is only an example. Before anything is published for others, the name must be checked: `@f1` may already be taken on npm, and "F1" is a well-known trademark. Inside this repo it makes no difference.

## Plan

Each step ends with something agreed or something that runs.

**Current step: 2.** Agreed so far: everything about the Core DB except history (questions 5 and 6) and the points marked "being discussed" under [Configuration](#configuration) and [Interface](#interface).

1. **Object model.** Agree on objects, types and ports. Result: `GLOSSARY.md` and the first ADRs.
2. **Core DB.** Agree on its interface, contents, performance targets, indexes, live queries, persistence, on-demand values, configuration and history. Result: a design document.
3. **Protocol and subscriptions.** Agree on messages, fan-out rules and reconnecting. Result: a design document.
4. **First working slice.** A server, the Core DB, the Home Assistant plugin in its own process, and a page that lists the lamps and shows their live state. Switching them follows when reading works. It is finished when a test proves the log example above, without recording: two panels in one browser and one in another cause exactly one subscription at the owner, and none after all have closed.
5. **Explorer, with an architecture view.** A plugin showing clients, plugins, objects and live subscriptions. It comes early because it is the core of the vision and helps debug everything after it.
6. **Flow engine**, then **flow editor** with the generic node look and property editor.
7. **Custom node UI**, with a graph node and a script node as the first two examples.

[workflow.md](workflow.md) describes how each step is carried out, and [investigations.md](investigations.md) lists what must be researched or tried out along the way.

## Open questions

Questions for step 2 come first in the next session. The others wait for their step.

| # | Question | Blocks step | Suggested answer |
| --- | --- | --- | --- |
| 1 | What does the framework SDK contain? | 3 | A discussion of its own, after the Core DB and the investigation of [Vue versions](investigations.md#1-vue-versions-across-plugins). |
| 2 | What is a combining state input, and how many links can an input have? | 3 | A normal state input has one link from a state. A combining input has several and joins their values by a rule, such as "any is on". |
| 15 | Where are links stored, and does the hub or the flow engine carry data across them? | 3 | The hub, since it must follow the links of call-outs anyway. |
| 5 | Who decides what is recorded, and with which policy? | 2 | The type suggests, the user decides for each object. |
| 6 | May a single recording be kept longer than the overall settings allow? | 2 | Only if a user exempts it explicitly. |
| 9 | Who may connect, and what may they do? | 3 | Start on a trusted network with a token per client. Design permissions before any wider use. |
| 10 | Will there be more than one server? | 3 | One for now. |
| 11 | Do flow edits take effect immediately or on an explicit deploy? | 6 | Explicit deploy. |
| 12 | Can calls and streams be recorded too? | None | Decide after states and events work. |
| 13 | Can two clients exchange stream data directly? | None | Decide when the server becomes a bottleneck. |
| 14 | Which shared object types should exist, such as one for everything that can be switched? | None | Decide when there are concrete examples. |
