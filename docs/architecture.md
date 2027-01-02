# Architecture

How F1 hangs together. The details of each part are in its [design](design/), and how far each is built is in the [plan](../plan/README.md).

Each section says what comes **from the project owner** (the original ideas and later answers) and what was **proposed** by the assistant to fill a gap, and then agreed. Terms are defined in [GLOSSARY.md](../GLOSSARY.md), and decisions that are hard to reverse are recorded in [docs/decisions/](decisions/).

## Vision

Framework1, or **F1** for short, is a plugin-based framework in which everything that runs is represented by a live, typed object: a lamp, a script in a flow, a plugin. Clients find each other's objects through a central registry and exchange data through a central hub.

Three goals drive the design:

1. **The running architecture is visible.** A developer can open the system and see what is actually running and how it is connected, not a diagram someone drew.
2. **Data moves only when someone needs it.** Clients receive only what they subscribe to, and everything is sent only once per hop however many subscribers there are. Owners send their slow values to the server always, and fast values, events and streams only when there is a subscriber.
3. **Plugins are developed independently.** A plugin author needs the public packages and nothing else.

## Fixed so far

- TypeScript everywhere, in one monorepo. Version 6 for now, because `vue-tsc`, which checks the types in Vue files, does not work with version 7 yet (`vue-tsc` 3.4.4 with TypeScript 7.1.2, tried on 2026-12-23).
- Bun on the backend, Vue on the frontend.
- A small core that loads nearly everything else as plugins, and never depends on one.
- The core is as independent as possible and makes no assumptions about what F1 is used for. It gives a framework to any application, whether that is a home or an AI harness. The owner decided it, 2026-12-28.
- The Core DB, a live key-object store with indexing, is a fixed part of F1 with an interface of its own. It is not a plugin.
- The Core DB is designed in detail before anything is built on top of it.
- Clients hold only the latest value of each state they subscribe to.
- The value of a state is always sent to the server, unless the owner marks it `onDemand: true` because it changes very often ([ADR 0001](decisions/0001-values-are-sent-unless-on-demand.md)).
- Objects marked `persist: true` are saved in SQLite by the Core DB. The provider of the object sets the mark, not the user.
- What a user has set is saved before the user gets a confirmation. A crash may lose up to a minute of everything else.
- A query filters on ID, type, tag, owner, and online or offline, but not on values. It returns basic information about objects.
- The operations are `get`, `subscribe`, `set`, `patch`, `emit` and `call`. Object types, value types and indexes are objects themselves.
- The Core DB normally runs inside the server process, but can be moved to its own process without changing its interface.
- The Core DB can record the history of selected states and events. Configurable policies decide how recordings are compacted and deleted as they age.
- A subscription can ask for history, by time or by number of entries.
- A plugin can tell what its outputs were before F1 recorded them, and F1 [asks for it](design/core-db.md#backfill) by itself.
- Type names contain a version, and a plugin's own types start with its name: `hue.lamp@1`.
- A client can be anything that implements the protocol: a browser, a background program, or a device such as an ESP32.
- As much as possible is a plugin, including the flow editor and the Explorer. A plugin can be developed and tested completely on its own.
- Stream data passes through the server but not through the Core DB. Direct connections between clients are a separate, later discussion.
- The first use is a personal home system: about 1,000 objects, under 1,000 updates per second in total, and 1 to 100 streams. The design must be able to grow into something much larger, such as an industrial automation platform.
- Messages are JSON over WebSocket with full addresses, and a client that has lost its connection starts again from the beginning.
- Every client must be approved by a user, from the first version.
- Links are objects, and the hub carries the data across all of them ([ADR 0005](decisions/0005-links-are-objects-carried-by-the-hub.md)).
- There is one server for now.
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
- **IDs and messages do not assume a single server.** Agreed: there is only one for now. A gateway plugin can connect several later, with IDs such as `gateway/hue/lamp-3`.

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

- **Owner.** Agreed: the client whose name the ID begins with. Only the owner changes the object's outputs.
- **ID.** Agreed: the name of the owner, `/`, and any text the owner chooses. See [IDs](design/core-db.md#ids) and [ADR 0004](decisions/0004-object-ids-contain-their-owner.md).
- **Location.** This could mean two things, and they should stay separate:
  - *Where it is physically*, such as a room. Start with tags. Add a place hierarchy (house, floor, room) only when a feature needs it.
  - *Where it runs*, meaning host and process. This belongs to the owning client, so it can be looked up instead of repeated on every object.
- **Tags from two sources.** A plugin announces a lamp, then a user tags it "living room". When the plugin restarts and announces the lamp again, the user's tag must survive. Agreed: the two are kept apart as `tags` and `userTags`, and queries search both.

### Configuration

Users configure an object in its `config` section, and the Core DB keeps it. See [Configuration](design/core-db.md#configuration) in the Core DB design.

## Types

**From the project owner.** Plugins and clients register types so the rest of the system knows them. A type name contains a version, so that different iterations of a type can be told apart: `lamp@1`. A type that belongs to a plugin starts with the plugin's name and a dot: `hue.lamp@1`. A small set of types without a prefix is shared by everyone. The version is a whole number that goes up only when a change would break existing users of the type. For a shared type, that is every change of what a port means, also one more choice in a list, since F1 has saved the type and refuses another description of it. [Script types](design/script-types.md), which users make, get a new one with every change. Searching for `lamp` finds every version, and `lamp@1` only that one. An object can list both `lamp@1` and `lamp@2`, so that older clients still work. Type information should help both the programmer and the user of the flow editor.

**When two types on one object have a port with the same name**, the object gets one shared port if the definitions are identical. If they differ, the object is refused with a clear error. The author can avoid this by giving the ports different names, such as `lampOn` and `speakerOn`.

**Proposed.**

- **From the project owner: a type is an object too.** `lamp@1` is described by the object `type/lamp@1`, which has the type `type@1`, and a lamp refers to it by name. No separate operation is needed to register a type, and the Explorer can show them all. The ports are under `definition`, since the type itself has no ports. Type objects are persistent, so that a lamp can be understood while its plugin is offline.
- **A type describes ports.**
- **An object may add its own ports**, in its [`definition`](#definitions-on-objects). A script needs this, since every script can have different ones.
- **`type` is an ordered list, not a hierarchy.** An object with `["device@1", "lamp@1"]` has the ports of both. The order matters only for the UI (see [User interface](#user-interface)).
- **Definitions are readable at runtime.** The generic property editor and the flow editor need to know the form of each value, which TypeScript types alone cannot tell them. See [Value types](#value-types).

### Definitions on objects

**From the project owner.** An object can describe ports and configuration of its own in an optional `definition`, in exactly the same form as a type. A script does this, since every script is different, and so does a sensor, since each has its own unit.

This is a general convention. A node in a flow, the property editor and the Explorer all find out in the same way what an object has: from its types and its own definition together. The framework SDK puts them together, so that nobody has to know where a port was described. If the object and one of its types describe the same port differently, the object is refused, as with two types.

The objects that represent types are the exception. The `definition` of `type/lamp@1` describes lamps, and not ports of the type object itself.

## Ports

**From the project owner.** An object's inputs and outputs are its ports. Each port has a port type (state, event, call or stream) and carries data of a value type.

In code, an object's call inputs are found in `calls` and its call outputs in `outgoingCalls`. Both are named from the object's own point of view: calls are made **to** it, and outgoing calls are made **from** it.

| Port type | As an output | As an input | A new subscriber receives |
| --- | --- | --- | --- |
| State | The actual value, published by the owner | The requested value, which others ask the owner to apply | The current value |
| Event | Something happened, with data if needed | None, see [Events and calls](#events-and-calls) | Nothing earlier, unless [history](design/core-db.md#history) is requested |
| Call | An outgoing call: the object calls another object | A call: others call this object | Not applicable |
| Stream | Continuous data the object delivers | Continuous data the object receives | Data from now on |

![Table of port types. State, stream and call have inputs and outputs. Event has only outputs.](images/ports.svg)

State and events often describe the same thing from two sides. A tape deck has the events started, paused and stopped, while its state is stopped, starting, playing or stopping.

Two consequences to be aware of:

- **A lamp has `on` twice.** The input is what someone asked for and the output is what the lamp reports. They differ while the lamp is switching, or when it is unplugged.
- **An event has no current value.** A log panel that only subscribes opens empty and stays empty until the next line arrives. Earlier lines have to come from the [history](design/core-db.md#history).

### Debug ports

**From the project owner.** A port whose name begins with an underscore, such as `_traffic`, is for debugging. Any plugin can have them. They work like other ports and are not secret, but are kept out of the way: the [Explorer](design/explorer.md) and the generic property editor show them in a section of their own, which is closed at first, and the flow editor does not show them on a node.

### Linking ports

**From the project owner.** A link goes from an output to an input. It is an object itself, and the hub carries the data across it ([ADR 0005](decisions/0005-links-are-objects-carried-by-the-hub.md)). There are five combinations:

![The five possible links, each with a short explanation](images/links.svg)

| Output | Input | What happens |
| --- | --- | --- |
| State | State | The input follows the output. It gets the current value at once, and then each new value. |
| Event | State | The event sets the input once, and the input keeps the value as its state. |
| Event | Call | The event makes the call. Its data becomes the arguments, and the result is discarded. |
| Outgoing call | Call | The outgoing call makes the call and gets the result. It is linked to exactly one call. |
| Stream | Stream | The input receives each value. The source runs only while it has a receiver. |

### Events and calls

Events and calls are different as outputs, but only calls are inputs ([ADR 0002](decisions/0002-calls-are-the-only-way-to-receive-events.md)). What differs is who decides where it goes, and what it means if nobody is there:

| | Event output | Outgoing call |
| --- | --- | --- |
| Who chooses the receiver | The receivers, by linking to it | The object that makes the call |
| Number of receivers | None, one or many | Exactly one |
| Nobody there | Normal | An error |
| Examples | A doorbell is pressed | A door is told to unlock |

An object that receives something cannot tell, and need not know, whether an event or an outgoing call caused it. There are therefore three port types for inputs (state, call, stream) and four for outputs (state, event, outgoing call, stream).

### Value types

**From the project owner.** A value type has a `type` that gives its name and version, just like an object type. The framework defines the standard ones, and plugins can add their own. A value type can have options, such as a range for a number, a list of choices for an enum, and a default value. Objects and ports have an optional description, which the UI shows. It should be filled in whenever possible. Outputs, inputs and calls can also have a `name` for people, such as "Power-on level". Without one, the UI makes a name from the ID of the port.

Every port type needs value types: a state has one for its value, an event for its data, a stream for its content, and a call has one for its arguments and one for its result. Two ports can be linked when their value types match.

**From the project owner.** `valueType` is a name, or a name with options:

```ts
outputs: {
  on: { portType: "state", valueType: "boolean@1", description: "Whether the lamp gives light" },
  brightness: { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" } },
  mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "auto", name: "Automatic" }, { value: "manual", name: "Manual" }] } },
}
```

A call has no port type to choose, since only a call can be in `calls`. It has named arguments and a result:

```ts
calls: {
  blink: {
    description: "Turns it on and off",
    arguments: {
      times: { valueType: { type: "number@1", min: 1, max: 10 }, description: "How many times" },
      color: { valueType: "rgb-color@1", optional: true },
    },
    result: "boolean@1",
  },
}
```

A call without `result` gives the caller `null`. Names of arguments that begin with `f1` [are reserved](design/protocol.md#inputs-calls-and-errors-on-objects).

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
| `audio@1` | `formats` that are offered, such as sample rate and channels. For streams |
| `video@1` | `formats` that are offered: [`mjpeg` or `fmp4`](design/video.md#what-is-in-a-video-stream). Can include sound. For streams |
| `bytes@1` | `format`. For streams of any other type |

When a source offers several formats, [the receiver chooses one](design/protocol.md#streams) when it opens the stream. Sound without compression is `{ audio: "pcm-s16", sampleRate: 48000, channels: 1 }`: 16-bit whole numbers, little-endian.

- **A default value is allowed for configuration, inputs and arguments, but not for outputs.** An output with a default would look like a real measurement.
- **The owner checks the values it receives.** See [Configuration](design/core-db.md#configuration).
- **The format is our own instead of JSON Schema**, which was the earlier proposal. JSON Schema has no units and no names for choices, and it can be generated from this format if another tool needs it.

**From the project owner: dates and times in messages.** The UI shows them in whatever form the user prefers.

| Value type | In a message |
| --- | --- |
| `date-time@1` | Milliseconds since 1970, like `ts` |
| `duration@1` | Milliseconds |
| `date@1` | A text, `2026-12-23`. It is a day in the calendar and not a moment, so it must not change with the time zone |
| `time@1` | A text, `14:30` or `14:30:15`, for the same reason |

`json@1` is for plain data whose form is not known in advance, such as the reply of a web service or a message from MQTT. It can only be linked to another `json@1`.

A plugin gives a value type a name of its own when it is used in many places: `climate.temperature@1`, based on `number@1` with the unit °C.

### Base types

**From the project owner.** Every object can have these fields, whatever its type: `id`, `type`, `name`, `description`, `tags`, `userTags`, `owner`, `online`, `persist`, `definition`, `config`, `recording`, `inputs`, `outputs`, `calls` and `outgoingCalls`. Every object also has the state output [`error`](design/protocol.md#inputs-calls-and-errors-on-objects), an array of strings.

**The `name` is optional.** The Explorer and the flow editor show it instead of the ID if the object has one. The ID can still be seen.

F1 itself defines these types, because it needs them to work:

| Type | Represents |
| --- | --- |
| `type@1` | An object type |
| `value-type@1` | A value type |
| `index@1` | An index object |
| `link@1` | A [link](design/protocol.md#links) from an output to an input |
| `client@1` | A connected program or device, with its version and computer. F1 itself is one of them. An administrator [approves, disables and revokes it](design/protocol.md#who-may-connect) with calls |
| `plugin@1` | A plugin that is used: its version and icon, what is wrong with it, where its UI is, and whether it is [disabled](#disabling-a-plugin) or [missing](design/framework-and-apps.md#states-and-events) |
| `plugins@1` | The [plugins](design/framework-and-apps.md#plugins-that-are-found) that F1 has found and that are not used, and the calls that look for them and add one. There is one, `f1/plugins` |
| `app@1` | What the [app](design/framework-and-apps.md#an-app) is called, its icon, and the tag that lists are grouped by. There is one, `f1/app` |
| `recording-policy@1` | How recorded history is compacted and deleted as it ages |
| `notification@1` | A current notification. See [notifications](design/notifications.md) |
| `notification-source@1` | What notifications come from, where an administrator chooses the recipients |

### Shared types

A shared type belongs to no plugin. The framework SDK, `@f1/sdk`, has only those that F1 itself gives a meaning. Those that the plugins of one app share are in the SDK of that app, such as `@home/sdk`, as the owner decided 2026-12-29. See [the framework and apps](design/framework-and-apps.md).

**From the project owner.** An ability is a type of its own, and an object has every type that fits. A lamp that can be dimmed is both a light and something that can be switched: `["dimmable-light@1", "light@1", "switchable@1"]`. Whoever looks for everything that can be switched finds it, and so does whoever looks only for lights.

These are in `@home/sdk`:

| Type | Outputs | Represents |
| --- | --- | --- |
| `switchable@1` | `on`: `boolean@1`, also as an input | Anything that can be turned on and off, such as a lamp or an outlet |
| `light@1` | None | A lamp of any type |
| `dimmable-light@1` | `brightness`: `number@1`, 0 to 100 %, also as an input | A lamp that can be dimmed |
| `color-temperature-light@1` | `colorTemperature`: `number@1`, K. Each lamp describes its own input, with its limits | A lamp that can change between warm and cold white |
| `color-light@1` | `color`: `rgb-color@1`, also as an input | A lamp with colours |
| `device@1` | None | Something physical in the home, or a service that it uses |
| `sensor@1`, `push-button@1`, `media-player@1`, `camera@1`, `cover@1`, `lock@1`, `climate@1`, `fan@1`, `vacuum@1`, `siren@1`, `weather@1` | None | What the object is |

These are in `@f1/sdk`, besides those of [notifications](design/notifications.md):

| Type | Outputs | Represents |
| --- | --- | --- |
| `plugin-configuration@1` | None | Has the [configuration of its plugin](#configuration-of-a-plugin) as a whole |
| `mcp-tools@1` | `tools`: which of its calls are tools | Gives [AI agents](design/mcp.md#how-a-plugin-tells-about-its-tools) tools, which are its calls |

`rgb-color@1` is a value type based on `record@1`, with `red`, `green` and `blue` from 0 to 255. It is in `@f1/sdk`, since a colour is a value like a number, and not only for lamps.

Agreed:

- **The types without ports** only say what an object is, so that it can be found and can later get a look of its own. They get ports when F1 agrees on what all of them have.
- **`light@1` has no ports.** It only says what the object is. Without it, a lamp that can only be turned on and off could not be told apart from an outlet.
- **The object lists all its types itself.** `dimmable-light@1` does not bring `light@1` with it, because a [type list is not a hierarchy](#types).
- **They are part of an SDK**, that of F1 or that of the app, since a plugin may depend on nothing else.
- **The inputs are added** when something can use them. `switchable@1` gets `on` and `dimmable-light@1` gets `brightness` with the [switching of lamps](../plan/4.2-switching-lamps/spec.md). That breaks nothing, so the version stays 1.

## Core DB

The live store of all objects: it finds them by type and tag, holds the latest values, saves what must survive a restart, and records history. It has a [design document of its own](design/core-db.md), which also defines the operations that every client uses: `get`, `subscribe`, `set`, `patch`, `emit` and `call`.

## Subscriptions and fan-out

**From the project owner.** Several views of the same output in one browser cause one subscription to the server. When the last one closes, the subscription is cancelled. The same principle applies at every point where data fans out.

| Fan-out point | Many | One |
| --- | --- | --- |
| Client library | [Scopes](design/framework-sdk.md#sharing-subscriptions) in one program, such as the components in a browser tab | Subscription to the hub |
| Hub | Clients | Subscription to the owner |
| Owner | Subscribers of any type | Reason to produce the data at all |

Several tabs in one browser could share a connection too. That can be added inside the client library later without changing the protocol.

The log example, step by step:

1. A panel shows the `log` output of a script. The client library has no subscription to it, so it asks the hub.
2. The hub has none either, so it asks the owner, which starts sending log events.
3. A second panel in the same browser opens the same log. The client library adds it locally, and no second subscription is made.
4. A second browser opens the same log. The hub adds it, and the owner notices nothing.
5. Panels close. Each client cancels when its last panel closes, the hub cancels when its last client does, and the owner stops sending.

This assumes that `log` is not recorded. If it is, the Core DB is one more subscriber, and the owner keeps sending after the last panel has closed.

The [protocol design](design/protocol.md#subscriptions) has the exact rules, such as what happens to a client that reads too slowly.

## Network protocol

**From the project owner.** A defined protocol towards any type of client.

The protocol has a [design document of its own](design/protocol.md). Messages are JSON over WebSocket, and the protocol does not depend on that transport. Stream data is binary and uses a connection of its own, so that a video stream cannot delay a light switch.

**"Via a central hub, but only where needed"** means that clients receive only what they subscribe to. It does not mean that clients bypass the hub. Two clients that are both connected to the server have no connection to each other, so stream data passes through the server too, without touching the Core DB. The hub sets up every stream, which also makes it visible in the architecture view. Direct connections between clients may be considered later.

## Plugins

How to make one is in the [guide for plugin developers](plugin-guide.md).

**From the project owner.** A plugin can provide any modular part that the framework can take in:

- Object types and value types
- Objects
- A plugin server, which runs in its own process as a client
- Node definitions for flows
- UI for nodes and for objects

All of it is optional, and more can be added later. A plugin with only UI has no process.

### Where a plugin runs

Every plugin runs in a process of its own. A crash affects only that plugin, which the core restarts.

**From the project owner.** The Core DB is not a plugin but a part of F1, and normally runs inside the server process. Every query goes through it, so a separate process would add a hop to all of them. It must still be possible to move it to its own process if it causes trouble. Its interface is therefore asynchronous, exchanges only plain data and hides how the two are connected.

F1 starts the Core DB first and then loads the plugins. The plugins to start, and their configuration, are persistent objects owned by F1, so that a stopped plugin is still visible.

### Configuration of a plugin

What is configured for a plugin as a whole, such as when the flow engine removes old versions, is the configuration of an object that the plugin announces. It is described in the same form as the inputs and the configuration of any object.

- **The object has the type `plugin-configuration@1`** besides its own, `pluginConfiguration` in the SDK. Admin finds it by that, and the plugin then has a button for its configuration in the list. A plugin can have several such objects.
- **The configuration of a single thing,** such as a lamp, does not have the type, and is only in the Explorer.
- **It is the same in Admin and in the Explorer.** Both show `ConfigurationEditor`, which the [page provides](design/main-frame.md#common-look).
- **It can be changed while the plugin is not running,** since the Core DB keeps it.
- **What a plugin needs to connect to something outside** is configuration too, such as an address and a token. The window in Admin also shows what is wrong with the plugin, so that a wrong token is seen where it is typed in. [Secrets](decisions/0017-secrets-are-readable-in-the-database.md) are never shown.
- **`.env` is only for what F1 needs before it can start,** such as `F1_PORT`, `F1_NAMES` and `F1_DATA_FOLDER`.

### Disabling a plugin

An administrator can disable a plugin that causes trouble, while everything else runs. The object of the plugin, `plugin@1`, has the call `setDisabled` and the outputs `disabled` and `ui` for this. The rules for who may call it are [those for clients](design/protocol.md#who-may-connect).

- **Its process is stopped and not started again**, also after F1 has restarted. Enabling starts it at once.
- **Its UI disappears from every open page at once**, and returns when it is enabled.
- **The admin plugin can be neither disabled nor [removed](design/framework-and-apps.md#states-and-events).** The app says so in `required`, with a reason such as "to approve new devices", and the hub does not know its name. Whoever tries is told the reason. The object has none of the calls, so a page can see beforehand that there is nothing to choose.
- **What the plugin has said in `error` is removed**, and so is the reason if it had stopped by itself. A disabled plugin has not failed.
- **`ui` tells the page where the finished UI is.** The address changes when the content does. It is missing for a plugin without UI and for one that could not be compiled, and `error` then says why. The same goes for one that needs something that the Vue of the page does not have, and the text then names it. The plugin server runs all the same.
- **`server` says whether the plugin has a plugin server.** A plugin that has stopped can then be told from one that has only UI.
- **`disabled`, `missing`, `ui`, `server`, `version` and `icon` belong to F1.** A plugin may set the other outputs of its own object, as [before](design/protocol.md#inputs-calls-and-errors-on-objects).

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

1. The flow SDK defines a **template with slots**: a component with a name and a version, `flow.node@1`, and named slots such as `title` and `body`. The [node UI design](design/node-ui.md) has all of them. The template in the SDK is almost empty.
2. The Home Assistant plugin writes one normal Vue component for its lamp. It uses the template and fills the slots it wants. It registers the component with F1: "for `flow.node@1` and the type `light@1`, use this".
3. The flow editor provides the real template, with borders, ports and default content.
4. F1 only connects the names. It does not know what a node is.

```vue
<NodeTemplate>
  <template #title>{{ node.name }}</template>
  <template #body><LampSwitch :lamp="node.objectId" /></template>
</NodeTemplate>
```

**From the project owner. A node decides for each slot what happens to it:**

| The plugin | Result | Example |
| --- | --- | --- |
| Leaves the slot out | The default of the flow editor is shown | Only `body` is filled, with a button. Heading, inputs and outputs stay, and the button is below them |
| Fills the slot | The content of the plugin is shown | A heading with an icon |
| Fills the slot with nothing | The part is removed | An empty `heading` gives a node without a heading |
| Fills the slot `node`, which is around all the others | Everything is replaced | Only one big button, or one large text |

The flow editor always places the marks of the ports at the edges, since a link needs a port to attach to. A port that has a link is there also when the node has removed it.

All of this has been tried and works. The third row needs help from the SDK: a plain Vue slot that is filled with nothing shows its default again. The framework SDK therefore contains a small component for the parts of a template, which every template must use.

What follows from this ([ADR 0003](decisions/0003-plugins-extend-ui-with-vue-slots.md)):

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
| Controls, such as a switch and a slider | Framework SDK, and the page provides them |
| The slots of an object, and its rows, cards and history graphs | Explorer SDK, see the [object UI design](design/object-ui.md) |

**Today** a plugin decides what its nodes look like. The panel of the flow editor has the settings of a block, and for a device the same property editor as the Explorer.

**The property editor is a part of the Explorer**, not a plugin of its own. The flow editor shows the same property editor for the selected node, through the Explorer SDK. If the Explorer is not installed, the flow editor still works, but devices cannot be configured there. The two are therefore installed together by default.

### Developing and deploying plugins separately

**From the project owner.** Plugins must be both developed and deployed separately.

The plugins in this repo are compiled as this section says. What it says about plugins from outside the repo, such as the manifest and the fallback, is agreed but [not built](../plan/README.md#later).

**Developing.** Two ways are supported:

| | Only the plugin | With all of F1 |
| --- | --- | --- |
| Where the plugin is | In a repo of its own | In a copy of the F1 repo, under `plugins/` |
| The SDKs | Installed as normal packages | The source code in the same repo |
| F1 itself | One that is already running, on the same computer or elsewhere in the home | Started from the source code with `bun run dev` |
| Suits | Someone who only makes a plugin | Work on F1, or on a plugin and an SDK at the same time |

In the first way, the plugin server is a client like any other, and the UI comes from the plugin's own Vite server and updates while it is edited. The UI part has been [tried and works](research/slots-across-plugins.md). While a plugin is being developed, it takes the place of the installed version with the same name.

The source code of a plugin is the same in both ways, so a plugin can be moved from one to the other.

**Deploying.**

- Every plugin has its own version and is released when it is ready, independently of F1 and of other plugins.
- A finished plugin is one package with its manifest, its plugin server, the source code and a finished build of its UI, and **its own dependencies**. It can use any npm package it needs, and two plugins can use different versions of the same one. The only exceptions are the core, which a plugin never contains, and Vue, which the page provides unless the plugin runs in the fallback.
- The manifest says what the plugin needs: the protocol version, the templates it uses, and the version of Vue it was built with. F1 checks this before it starts the plugin, and says clearly what is wrong if something does not fit.
- Installing, updating or removing a plugin starts or stops only that plugin server. Open pages can load the UI of a new plugin at once. After an update, an open page keeps the old UI until it is reloaded, so it should tell the user.

**F1 compiles the UI of a plugin when the plugin is installed, and again when F1 is updated** ([ADR 0003](decisions/0003-plugins-extend-ui-with-vue-slots.md)). The plugin contains the source code of its UI, and F1 builds it with its own version of Vue. This has been [tried and works](research/slots-across-plugins.md#compiling-at-installation).

- The compiler and the running Vue always have the same version, which removes the case that Vue makes no promises about.
- A plugin can no longer bring its own Vue by mistake, because F1 controls the build.
- The plugins in this repo are compiled when F1 starts, and only if the source code of the plugin, of an SDK that it uses or the version of Vue has changed.
- The result is one JavaScript file that brings its own styles. It is kept in `framework/main-frame/dist/plugins`, or in `plugin-ui` in the data folder for one that an administrator has added, and nothing is written in the folder of the plugin. Its address contains a fingerprint of what it was made from.
- The page has Vue as a file of its own, and an [import map](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap) tells the browser that this is what `vue` means, for the page and the plugins alike.
- When F1 gets a new version of Vue, it builds all plugins again. It can also do this as a test before the upgrade, and list the plugins that would fail.
- F1 notices before the plugin starts if it needs something that the Vue in F1 does not have. This covers what is imported by its name, but not what is reached through `import * as Vue`.
- **A UI that cannot be loaded, or that throws an error, says so in its own place on the page**, with the name of the plugin. Everything else goes on, also what the same plugin could still draw.
- **An open page keeps the UI it has** when F1 has got a new version of it, and says that a reload gives the new one.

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

It has a [design document of its own](design/explorer.md). The [architecture view](#seeing-the-running-architecture) is a part of it, since both show the objects that exist and how they are related.

## Flows

**From the project owner.** A flow-based editor in which nodes represent objects. Flows run on a server. There is a [design document of its own](design/flows.md).

**Proposed.**

- The flow engine and the flow editor belong to one plugin: the engine is its plugin server, and the editor is its UI.
- Agreed: a node that shows an object from another plugin has no object of its own. The flow, which is persistent, stores the ID of the object, what it was called, and the position and links of the node. If the object is missing, the node can still be drawn, marked as missing. Nodes that exist only in the flow have a persistent object.
- A node either **refers to** an existing object, such as a lamp owned by another plugin, or **is created by** the flow, such as a script node. In the second case the flow engine owns the object. Deleting the first type of node leaves the lamp alone, and deleting the second removes the object.
- Agreed: the hub carries the data across every [link](design/protocol.md#links), also between two nodes in the same flow.
- **From the project owner, 2026-12-25: changes to a flow take effect on an explicit deploy,** and not while it is being edited.
- **From the project owner, 2026-12-25: each flow runs in a thread of its own** ([ADR 0014](decisions/0014-each-flow-has-a-thread.md)), so an endless loop in a script stops only its own flow.

### Look of the flow editor

**From the project owner, 2026-12-23:** the flow editor should be made by ourselves, without a graph library.

**From the project owner.** Early drawings, meant as inspiration for when the editor is designed. Inputs are on the left side of a node and outputs on the right.

| Before linking | While a link is drawn | Linked |
| --- | --- | --- |
| ![Unlinked ports are outlines](images/symbols-not-linked.svg) | ![Inputs that can accept the link light up, and the others are dimmed](images/symbols-drawing.svg) | ![Linked ports are filled and take the colour of the link](images/symbols-linked.svg) |

What the drawings show:

- **Each port type has a colour and a shape:** state is a blue circle, event a yellow diamond, call a purple square, and stream a green upright bar.
- **Each link has a line style:** state is solid, event dashed, call double, and stream thick. The link and its input take the colour of the output.
- **An input with a tip on its left side accepts events.** That is every call input and every state input.
- **An empty port is an outline, and a linked port is filled.**
- **While a link is drawn**, the inputs that can accept it light up, and the others are dimmed.

## User interface

**From the project owner.** Nodes have a general look and a general property editor, generated from their inputs and outputs. A plugin can customise both, for example to show a graph in the flow or a code editor for a script. See [What a plugin contains](#what-a-plugin-contains).

**Proposed.**

- The default UI and property editor are always available, so a plugin without any UI code is still usable.
- A plugin supplies custom Vue components **per type**. If several of an object's types have a custom look, the first in its `type` list is used. The property editor instead shows one section per type.
- Custom components receive the object through the client library, so they share subscriptions like everything else.
- Plugins are built separately, so their components must be loaded at runtime, and they may be built with different versions of Vue. This [has been tried and works](research/README.md#1-vue-versions-across-plugins).

## Seeing the running architecture

**From the project owner.** A developer can see the actual architecture of what is running, because everything is an object.

**Proposed.**

- Clients, plugins and flows are announced as objects with their own types. The [configuration of a plugin](#configuration-of-a-plugin) is that of one of its objects, and is changed like any other. The architecture view is then an ordinary client with no special access.
- Subscriptions are **not** objects. Watching them would create more subscriptions, which would themselves have to be shown. Agreed: each client object instead has three on-demand outputs for debugging, [`_subscriptions`, `_traffic` and `_requests`](design/explorer.md#subscriptions-and-traffic).

## Monorepo

**From the project owner.**

- There is one thing to start, not several.
- Shared libraries are in `framework/`.
- Plugins are developed independently and build on an SDK provided by Framework1. What the SDK contains is a discussion of its own.
- The flow plugin is a plugin like any other, not a part of Framework1.
- The first real plugin connects to the Home Assistant server that is already running, and exposes its entities as objects: 815 in the owner's home, and 146 devices. It only reads at first, and then also switches lamps, without a setting for it.
- Tests are in a `test` folder next to the `src` folder.
- A plugin's tests can run alone. The tests of all plugins are run only when something shared has changed.

### Proposed folders

```
package.json        `bun start` starts everything for daily use, and `bun run dev` for development
framework/          What every app is built on. It uses nothing in the other folders
  protocol/         Messages between clients and the hub
  core/             Plugin loading, hub, fan-out
  core-db/          Object store, indexes, queries, history
  sdk/              The framework SDK: what every plugin needs
  server/           Runs an app: starts the core and its plugins, and serves the web page
  main-frame/       The web page: almost empty, and filled by the UI of plugins
  test-hub/         The real hub and Core DB in memory, for tests
  browser-test/     An app with a browser that a test controls, for the tests of apps
plugins/            The generic ones, which use nothing in `apps/`
  audio/            Browsers as microphones and speakers, speaker groups, push to talk, and players of files and internet radio
    sdk/            The audio SDK: what other plugins need to record and play in a page
  flow/             Flow engine and flow editor
    sdk/            The flow SDK: what other plugins need to provide nodes
  admin/            Approve, disable and revoke clients, and disable plugins
  explorer/         Browse all objects, and configure them in the property editor
    sdk/            The Explorer SDK: what other plugins need to provide object UI
  history/          Browse what has been recorded, and choose what is
    sdk/            The history SDK: what other plugins need to lead to it
  speech/           Turns speech into text and text into speech, with voices that are made on a page. `python` has the programs with the models
    sdk/            The speech SDK: the buttons with which other plugins hear and speak
  model-providers/  The programs and services with AI models, and the local proxy through which they are used
    sdk/            The model providers SDK: how other plugins ask models, and show what there is
  orchestrator/     AI agents, and teams of them that work on tasks
    sdk/            The orchestrator SDK: what a harness needs
  pi/               A harness that runs Pi
  simple-harness/   A harness of F1 itself, which only needs a model
  video/            A browser as a camera, and a page with those that are
  plugin-template/  What a new plugin is made from, with made-up objects that show what a plugin can do. Only with `--template`
apps/
  home/             The app in the home of the owner. `src/app.ts` says which plugins it runs
    sdk/            Types that its plugins share, such as lamps
    plugins/        Those that only this app has
      home-assistant/ Everything in Home Assistant as objects
      teamspeak/    A TeamSpeak 3 server, its channels and who is there
      mcp/          Lets AI agents use F1
    browser-test/   Tests of the finished page
    docker/         F1 and Caddy in containers
  orchestrator/     Agents 1, an app for teams of AI agents. Its plugins are the generic ones
  print-shop/       A small made-up app that has nothing to do with homes, for tests and as an example
tools/              Runs all tests, and takes pictures of the page with a made-up home
```

`server` and `main-frame` are separate folders because one runs in Bun and the other in the browser, but they are started together. During development, `bun run dev` also starts Vite, which updates the page while the code is being edited. An edit in a component of a plugin is shown at once, and the rest of the page keeps its state. Only an edit in the entry point of its UI loads the page again. In daily use, `bun start` serves the finished page, and Vite is not running. It first builds the page, and the UI of each plugin, if their source code has changed. The page and the hub have the same address, `http://localhost:4100`, and `F1_PORT` in `.env` changes the port. Other devices in the home use the IP address of the computer instead of `localhost`, and `bun start` prints it. A name that the router gives the computer works when it is in `F1_NAMES` in `.env`, such as `F1_NAMES=f1.home.arpa`, with commas between several. F1 refuses other names, since the owner of a website could make its name lead to F1. `bun start` is a small program that runs F1 and starts it again when an administrator asks for [a new version](design/updating.md). Another app has a port and a data folder of its own in its `src/app.ts`, so that several can run on the same computer. `bun run administrator-code` prints the code that [approves a new browser](design/protocol.md#who-may-connect). During development, the page has the address that Vite prints, and only this computer can open it.

A plugin with every part looks like this. A plugin leaves out the folders it does not need.

```
apps/home/plugins/home-assistant/
  package.json
  src/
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
- **The core never depends on a plugin.** Each plugin describes itself in `f1-plugin.json`, only the app says which ones it runs, in `src/app.ts`, and the programs in `framework/server` get the path of that file. `tools/test/borders.test.ts` checks what each package uses. The page finds them with a query.
- **The UI of a plugin is in `src/ui`** and is the entry point `./ui` of its package. `bun run check` checks these folders with the project `plugins/tsconfig.json`, which knows Vue components and the browser.
- **What only a browser can show is tested in a real one**, with `bun run test:browser`. It starts all of F1 with a made-up Home Assistant and empty saved data, and uses the Edge that is installed on the computer, on a desktop of Windows that nobody sees. It is not a part of `bun test`, because it needs a browser.
- **Tests use the real hub and Core DB**, started in memory by the package `@f1/test-hub`, so a plugin can be tested without the rest of the system. A plugin has it only as a [development dependency](design/framework-sdk.md#test-hub).

### Workspaces

The monorepo is one repo with many packages. Workspaces are the feature in Bun that makes those packages work together, so no extra tool is needed. The main `package.json` lists the folders that contain packages:

```json
{ "workspaces": ["framework/*", "plugins/*", "plugins/*/sdk", "apps/*", "apps/*/sdk", "apps/*/ui", "apps/*/plugins/*"] }
```

After one `bun install`, the packages can use each other by name, and a change in one is seen by the others at once, without publishing anything. Each package still has its own `package.json` with its own version and dependencies.

A trial with Bun 1.4.2 showed:

- A package can import only packages it has listed as dependencies, and only their public entry point. This enforces the rules above.
- A plugin can depend on the SDK of the flow plugin without being able to import the flow plugin itself.
- `bun run test` in a plugin's folder runs only that plugin's tests.
- `bun run --filter '...@f1/sdk' test` runs the tests of everything that depends on the SDK. This is what to run when something shared has changed.
- `bun test --changed` is not enough for that. When a shared package changed, it did not run the tests of the plugin that used it.

### Package names

The name of a package is what other code writes to import it. The part before the slash is a scope that shows who made it.

| Folder | Package name | Used like this |
| --- | --- | --- |
| `framework/sdk` | `@f1/sdk` | `import { defineType } from "@f1/sdk"` |
| `apps/home/sdk` | `@home/sdk` | `import { light } from "@home/sdk"` |
| `framework/protocol` | `@f1/protocol` | Used by the core, the Core DB and the framework SDK |
| `framework/test-hub` | `@f1/test-hub` | `import { startTestHub } from "@f1/test-hub"`, only in tests |
| `plugins/flow` | `@f1/flow` | Listed as an installed plugin |
| `plugins/explorer/sdk` | `@f1/explorer-sdk` | `import { ObjectTemplate } from "@f1/explorer-sdk"` |
| `plugins/flow/sdk` | `@f1/flow-sdk` | `import { NodeTemplate } from "@f1/flow-sdk"` |
| `plugins/dashboard/sdk` | `@f1/dashboard-sdk` | `import { CardTemplate } from "@f1/dashboard-sdk"` |
| Someone else's plugin | `@acme/hue` | Installed from outside this repo |

The function `defineType` is only an example. Before anything is published for others, the name must be checked: `@f1` may already be taken on npm, and "F1" is a well-known trademark. Inside this repo it makes no difference.
