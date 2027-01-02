# Core DB design

Approved by the project owner, 2026-12-23.

The Core DB is the live store of everything that exists in a Framework1 installation. It knows every live object, finds objects by type and tag, holds the latest values, saves what must survive a restart, and records history. Terms are defined in the [glossary](../../GLOSSARY.md), and the [architecture document](../architecture.md) describes the system around it.

It is a fixed part of F1, in `framework/core-db`, and not a plugin. It normally runs inside the server process. Its interface is asynchronous and exchanges only plain data, so it can be moved to a process of its own. The hub handles connections and carries messages. The Core DB stores and finds. A client cannot tell which of them answers.

## An object

```ts
{
  id: "hue/lamp-3",
  type: ["device@1", "lamp@1"],
  name: "Reading lamp",
  description: "Beside the armchair",
  tags: { room: ["living room"] },
  userTags: { place: ["reading corner"] },
  owner: "hue",
  online: true,
  config: { transition: 2 },
  inputs: { on: { value: true, ts: 1798034700000 } },
  outputs: {
    on: { value: true, ts: 1798034701000 },
    power: { onDemand: true },
  },
}
```

An object names its types and does not repeat their definitions. The part of the object decides who may change it and what happens:

| Part | Changed by | What happens |
| --- | --- | --- |
| `type`, `name`, `description`, `tags`, `definition`, `outputs`, `persist` | The owner | Stored, and sent to subscribers |
| `inputs` | Anyone. The owner decides [which there are](protocol.md#inputs-calls-and-errors-on-objects) | Stored, sent to subscribers and passed on to the owner, who decides what happens |
| `calls` | The owner, by [answering them](framework-sdk.md#owning-objects) | Stored, and sent to subscribers |
| `config`, `userTags`, `recording` | Users | Saved before the reply. Kept when the owner announces the object again |
| `owner`, `online` | F1 | |

More detailed rules for access are a later discussion.

### IDs

An object ID is the name of the owner, `/`, and any text the owner chooses, such as `hue/lamp-3`. The text can be a UID.

- An ID is unique within one installation and is the same after a restart.
- The hub finds the owner from the ID, even before the owner has started. Everyone else treats the ID as one text.
- A name belongs to one client. It can have several connections, but [only one of them owns the objects](protocol.md#several-connections-with-one-name). A plugin in development takes the place of the installed one.
- The text can contain more slashes. A gateway to another installation can later own IDs such as `gateway/hue/lamp-3`.
- An object cannot move to another owner and keep its ID ([ADR 0004](../decisions/0004-object-ids-contain-their-owner.md)).

### Addresses

An address is an ID, or an ID followed by a colon and a path to one part of the object.

| Address | Means |
| --- | --- |
| `hue/lamp-3` | The whole object |
| `hue/lamp-3:outputs.on` | One output: its value and timestamp |
| `hue/lamp-3:outputs.on.value` | Only the value |
| `hue/lamp-3:config` | All its configuration |
| `type/lamp@1` | The object that describes the type `lamp@1` |
| `IDX/type=lamp@1` | An [index object](#queries-and-index-objects) |

The path always leads to a part of the object before the colon. An ID cannot contain a colon, so the first one always starts the path. An owner whose own IDs contain colons, such as the network address `00:17:88`, replaces them, for example with `-`.

### Types

A type is an object too. The object for `lamp@1` has the ID `type/lamp@1` and the type `type@1`. Value types are found under `value-type/`. F1 owns them all, so they remain when a plugin is gone, and they are persistent. The ports are under `definition`, since the type itself has no ports. A value type has `definition: { valueType: ... }`, which says what it is based on.

- **Any client can define a type**, by sending a `set` for its object. The owner is `f1` whoever sent it.
- **When a type exists already**, the plugin whose name it begins with can change it freely, and so can F1. Others can add ports and configuration fields, but get `conflict` if they describe an existing port as something else, and cannot change a field, such as whether it is secret. The names and descriptions of a shared type can be improved by everybody, and the latest count. A type can also have [names of its own](framework-sdk.md#defining-types), for one object of it and for several, and they never count as a part of what it means. An object can have names of its own for the ports of its types. Two plugins can therefore have different versions of a shared type, and none of them can break it for the other.
- **An object is refused with `conflict` if two of its definitions of a port differ.** The error names the port and both sources. Another name, description or [group](#settings) is not a difference, and neither is another suggestion for recording. Types that nobody has defined are allowed, and nothing is known about their ports.
- **The standard value types**, such as `number@1`, have no objects, because everyone knows them.

### Settings

A definition can say that a port is a setting, such as the brightness of a lamp after a power cut:

```ts
inputs: { powerOnLevel: { portType: "state", valueType: { type: "number@1", unit: "%" }, group: "setting" } }
```

- **`group` is `setting` or `connection`,** on an input, an output or a call. `connection` is what says how well something can be reached, such as whether it is available and how strong its signal is. It is left out for everything else. There was also `measurement`, which the owner dropped 2026-12-26: a measurement is an output like any other.
- **It only decides where the port is listed.** The Explorer has a card for the settings below the other ports, and last one for the connection. A new card on a dashboard shows neither. A program can use the port as any other.
- **Two types can differ in it for the same port,** as with its name and description. The first type counts.

## System objects

Some objects are only there for F1 or a plugin to work, such as clients, types, links and what makes dashboards. Most users never need to see them, so a list leaves them out until they are asked for.

- **They are the objects of F1 itself, all links, and those of a type with `isSystem: true`** in its definition. A plugin says it with `isSystem` in `defineType`.
- **It only decides what a list shows.** They work as any other object, and anybody can read them.
- **`systemObjectsFrom(f1)` of the SDK** tells which they are, so that all lists agree.

## Operations

| Operation | What it does |
| --- | --- |
| `get` | Reads once: an object, a part of it, or an index object |
| `subscribe` | The same, and then every change until cancelled |
| `set` | Creates an object, or replaces the owner's parts of it in one step. For the owner, typically when it starts |
| `patch` | Changes only what it contains. `null` removes a property, or the whole object |
| `emit` | Sends an event. For the owner, and for a developer who is testing. The event says who sent it |
| `call` | Asks an object to do something, and returns the result |

```ts
// The plugin that owns the lamp
f1.announce("lamp-3", { type: ["device@1", "lamp@1"], outputs: { on: { value: false }, power: { onDemand: true } } });   // sends set
f1.patch("hue/lamp-3", { outputs: { on: { value: true } } });
f1.emit("hue/lamp-3:outputs.switched", { by: "wall button" });

// A page
const lamps = f1.subscribe({ type: "lamp@1" }, ["outputs.on"]);
lamps["hue/lamp-3"].outputs.on.value;
f1.patch("hue/lamp-3", { inputs: { on: { value: true } } });
await f1.call("hue/lamp-3:calls.blink", { times: 3 });
```

- **An owner writes [`announce`](framework-sdk.md#owning-objects)**, which sends a `set` and remembers the object, so that it can be announced again after a lost connection.
- **A patch replaces a whole array**, and `null` can never be a value.
- **`emit` is not a patch.** Patches may be combined into the latest value when a receiver is slow. Two presses of a doorbell must stay two.
- **`call` covers outgoing calls too.** When an object uses its own outgoing call, the hub follows the link to the call at the other end.
- **The client library applies patches to one reactive object**, so the UI in Vue updates by itself.

### When the object or its owner is not there

| | Result |
| --- | --- |
| `subscribe` | Not an error. The data arrives when the object appears |
| `patch` of an input, or `call` | An error. For a [device that sleeps](protocol.md#devices-that-sleep), the latest value of an input is kept until it wakes up |
| `patch` of `config`, `userTags` or `recording` on an offline object | Works, and is saved |
| `patch` of an unknown ID | An error, so that a misspelled ID does not create an object |
| An input with a link | The link can exist first. When the object is announced, its input gets the current value of the output it is linked to |

### Time of a value

Every value has a timestamp, `ts`: a number with the milliseconds since 1970 in UTC, as given by `Date.now()` in JavaScript. The server sets it when the value arrives. The owner can send its own instead:

```ts
f1.patch("hue/sensor-1", { outputs: { temperature: { value: 21.5, ts: 1798034700000 } } });
f1.patch("garden/sensor", { outputs: { temperature: { value: 21.5, age: 600_000 } } });  // measured 10 minutes ago
f1.emit("hue/lamp-3:outputs.switched", { by: "wall button" }, { age: 5000 });
```

- A number is smaller than a text, has no time zone to misunderstand, and is easy to compare and to store. The Explorer shows it as a normal date and time.
- `age` is for a device without a clock. It can still count the milliseconds since it measured. The server turns the age into a timestamp.
- A sensor that has been asleep sends one patch for each measurement.
- A value older than the latest one is recorded in the history, but does not replace the current value.
- A timestamp in the future is replaced by the time of the server.
- A value without a timestamp from the owner always replaces the current one, also if the clock of the server has been set back.
- When an object is announced again with the same value and no timestamp, the value keeps the one it had. The restart of a plugin then changes nothing that others see.
- When a value is removed, `ts` stays and says when it went away. An older value that arrives late then does not bring it back.

## Queries and index objects

A query filters on ID, type, tag, owner, and online or offline.

- All conditions must be true, but each can list several values, such as "room is kitchen or living room". Types and tags are arrays of strings, and any string in them can match.
- `lamp` finds every version of the type, and `lamp@1` only that one.
- A condition on a tag searches both `tags` and `userTags`, and one on a user tag searches only `userTags`.

Each open query is an **index object** with a name made from its conditions, such as `IDX/type=lamp@1`. It has one property for each match, named after the ID. The name begins with `IDX/` and not `IDX:`, so that it follows the same rule as every other ID.

- Each match contains the basic information: ID, types, name, tags, user's tags, owner, and whether it is online. Everything else is subscribed to separately, which the client library can do for all matches in one message.
- A new match is a patch that adds a property, and a lost match sets it to `null`. Queries and objects therefore use the same messages.
- Identical queries have the same name and share a subscription.
- An index object exists only while it is used, and other queries do not find it.
- Programmers write `{ type: "lamp@1" }`, and the client library makes the name. The characters `% : = & , ?` inside a value are encoded as in a web address, so a colon becomes `%3A`.
- The name has one condition for each property, joined by `&`, and a comma between the values: `IDX/tags.room=hall,kitchen&type=lamp@1`. Conditions and values are in alphabetical order. A name in another order is refused with an error that gives the right one, because changes are sent with the name.
- A query must have at least one condition, and it can only be read as a whole.
- `IDX/?` lists all index objects that exist, for the Explorer and for debugging.
- `IDX/type=?` and `IDX/tags.room=?` list the values that exist, such as all rooms.

**Left out for now:** filtering on values, general "or", "not", and sorting. For "all lamps that are on", a client subscribes to `on` for all lamps and picks the right ones. Filtering on values can be added later as an optional condition.

## What is held and saved

| Data | Held in memory | Survives a server restart |
| --- | --- | --- |
| Objects | Yes | If persistent. Otherwise their owners announce them again |
| Types | Yes | Yes |
| Configuration, user's tags and recording settings | Yes, stored separately but shown on the object | Yes, for every object |
| Latest value of a state | Yes | If the object is persistent |
| Latest value of an on-demand state | Only in the hub, while someone subscribes | No |
| History | No | Yes |
| Stream data | No | No |

- **On-demand values.** The value of a state is always sent to the server, unless the owner marks the state `onDemand: true` because it changes very often ([ADR 0001](../decisions/0001-values-are-sent-unless-on-demand.md)).
- **Persistent objects.** The provider marks an object `persist: true` when nobody else would recreate it at start, such as flows, script nodes and plugins. Lamps from Home Assistant are normally not persistent, since the plugin announces them again.
- **What a crash may lose.** Five seconds of the values of objects that a client owns, which are saved together to spare the disk. Everything else is saved at once: what a user has set, the objects of F1 itself, and which persistent objects there are and what they have.
- **An owner reads what was saved for it** before it announces its objects again, since an announcement replaces everything that the owner decides. A persistent object that it does not announce stays, offline.
- **Private data.** F1 keeps some data for itself, which is not part of any object and which no client can read: the hashes of the clients' secrets and of the administrator code. It is saved in the same file.
- **Where it is.** In `data/framework1.sqlite` in the folder of F1, which Git ignores. `F1_DATA_FOLDER` in `.env` chooses another folder. The command that prints an administrator code opens the same file while the server is running. [Backups](backup.md) are copies of it and of the history.

### When the disk is full

Decided by the owner, 2027-01-01. The object `f1/disk` has the outputs `isFull`, `free` in GB, and `folder`, which is the data folder. F1 looks at the disk every 10 seconds, and notices a full one at once when something cannot be saved. Less than 10 MB free counts as full.

| | What F1 does |
| --- | --- |
| Less than 1 GB is free | Administrators get a warning. It ends when 1.5 GB is free |
| The disk is full while F1 runs | F1 keeps running. The page shows a red header to every user, and administrators get an alarm, which is shown also when it cannot be saved |
| The disk is full when F1 starts | F1 writes one sentence in the log and exits with code 76. The supervisor looks every minute, and starts F1 when there is space |

- **A change that cannot be saved is refused** with "The disk is full, so the change was not saved", and nothing of it is left in memory.
- **Values go on,** such as those of devices and flows. They are saved when there is space, and lost if F1 is stopped before that.
- **A client can connect.** When it was last connected is saved later, as the values of clients are.
- **History waits in memory,** up to 100,000 changes. After that, the time is a gap.
- **Notifications are shown,** and can be closed, also those of flows and plugins, such as about a water leak. They are kept in memory, [with the same limits](notifications.md#closing) as otherwise, and saved when there is space, also in the notification log. They are lost if F1 is stopped before that. Decided by the owner, 2027-01-02.
- **Everything works again by itself** when there is space.

### How long things exist

| | Removed when |
| --- | --- |
| Object, not persistent | Its owner removes it, or after five minutes offline. A [device that sleeps](protocol.md#devices-that-sleep) is not offline |
| Object, persistent | Its owner removes it or a user deletes it. Being missing when the owner reconnects never removes it |
| Object of a plugin, such as `plugin/hue` | An administrator removes the plugin. It stays when only the folder is gone |
| Type of a plugin | No object or other type uses it, and its plugin has been removed, or has been connected for five minutes without using it |
| Type without the name of a client in front | Never |
| What a user has set on an object | A user deletes it, or removes the plugin with [all that it has saved](framework-and-apps.md#states-and-events) |
| History | It is too old for its policy, or a user deletes it, or removes the plugin in the same way |
| Index object | The last subscription to it is cancelled |

An offline object keeps its values, marked as possibly outdated. The Explorer lists persistent objects that their owner no longer announces, and saved data whose object is gone, so that a user can clean up.

## Configuration

- A type describes the configuration fields with the same value types as ports, including default values.
- Who reads or follows the configuration by its own address, such as `hue/lamp-3:config`, sees the defaults of the fields that nobody has set. The object itself holds only what has been set.
- The Core DB stores only what a user has changed. A better default in a new version then reaches everyone who has not changed the field.
- The Core DB refuses a value that does not fit the described value type, such as its range or its choices. Only the owner can judge the rest.
- When a value does not work, it is kept so that the user can correct it. The owner reports it in the [`error` output](protocol.md#inputs-calls-and-errors-on-objects), such as "Address: no answer from 10.0.0.5".
- A user can enable a field as an input. While it is linked, the incoming value applies, and the last one is kept if the source goes offline. The stored value is not touched, and applies again when the link is removed.
- A text can be marked `secret: true`. One description that says so is enough. The value is sent only to the owner of the object, and for a plugin object to that plugin. Others see only whether it is set. It never appears in logs or history.

### From start to announced objects

1. F1 starts the Core DB, which reads everything that was saved.
2. F1 finds the plugin objects and starts those plugins. F1 owns the plugin objects, so a stopped plugin is still visible.
3. A plugin connects, creates its objects and announces them with `set`.
4. F1 answers with [the configuration of each object that has one](protocol.md#inputs-calls-and-errors-on-objects), with the defaults filled in. Later changes arrive in the same way.

What users have set on a single object, such as a lamp, is saved by the Core DB under the ID of the lamp.

- It is **not** part of the plugin's own configuration, because every plugin would then need its own storage and its own way to edit it. This way, a lamp is configured in the property editor like any other object.
- It does **not** make the lamp persistent, because the lamp would then still exist after it had been removed from Home Assistant.

## History

The Core DB can record states and events. What inputs are asked for is not recorded, and neither are [debug ports](../architecture.md#debug-ports). Recording calls and streams may be added later.

### Retention policies

A policy says how long entries are kept as they are, and how long as compacted ones. Which policy applies follows from the type of value, and cannot be chosen for an output. [ADR 0016](../decisions/0016-a-policy-follows-from-the-type-of-value.md) says why.

| Policy | Is for | Every entry | Then one for each hour | Then one for each day |
| --- | --- | --- | --- | --- |
| `numbers` | Numbers | 30 days | Until 1 year old | Until 5 years old |
| `choices` | Booleans and choices | 1 year | | Until 5 years old |
| `texts` | Texts and everything else, which cannot be compacted | 30 days | | |

- **An event follows the policy of the data that it carries,** and one without data that of booleans. A button that says how it was pressed is therefore kept as `choices`, and one that sends a text as `texts`.
- **Each policy is an object of F1** that is made when it starts, such as `policy/numbers`, with the type `recording-policy@1`. Its ages are configuration, so an administrator changes them, and what was chosen is kept.
- The fields are `everyEntry`, `eachHour` and `eachDay`, and each is the age in days up to which entries are kept like that. `texts` has only the first. History is therefore deleted after five years unless an administrator writes a higher age.
- Users cannot add policies of their own yet.

### Choosing what is recorded

Whether an output is recorded is yes or no. It can be said at four levels, and the most specific one applies:

| Level | Set by | Example |
| --- | --- | --- |
| 1. The definition of an output | The author of the type or of the object, as a suggestion | All thermometers suggest to record `temperature` |
| 2. A type | An administrator | No thermometers are recorded |
| 3. An object | An administrator | Everything on this heat pump is recorded |
| 4. A port of an object | An administrator | But not its `log` |

The author writes `recording` on the output:

```ts
outputs: { temperature: { portType: "state", valueType: { type: "number@1", unit: "°C" }, recording: true } }
```

An administrator's choices are in the `recording` part of the object, or of the type object. `null` takes a choice away, so that the level before it applies again:

```ts
f1.patch("heating/pump", { recording: { all: true, "outputs.log": false } });
```

- Without a choice at any level, nothing is recorded.
- **The rule is the function `recordingDecision`,** which also says who decided. The Core DB follows it, and the pages explain it with the same function.
- **Only administrators choose,** see [ADR 0011](../decisions/0011-administrators-decide-what-is-recorded.md). The choices are kept for the object also while it is gone.
- A type can also have a choice for one of its ports, and that comes before its `all`. If an object has several types with a choice, the first of them counts. The suggestion of the object itself comes before those of its types.
- Like a name, a suggestion in a shared type can be changed by everybody who uses the type.
- **A state that is always sent costs no extra traffic to record.** An on-demand state or an event does, because F1 then follows it all the time.

### What an entry is

[ADR 0010](../decisions/0010-history-holds-changes-and-what-is-not-known.md) says why.

- **An entry of a state is a change.** It holds from its `ts` until the next entry. The same value sent again makes no entry.
- **An entry of an event** is one occurrence, with its data.
- **What F1 cannot know is an entry too:** the state has no value from then on. It is made when the object goes offline, when the value is taken away, when recording stops, and when F1 itself is not running. If the owner says afterwards that the value has been the same since before the gap, there was no gap, and the entry is removed. If the owner says that it changed after the last entry but before the gap, the change is added at its own time, and there was no gap either.
- **If the clock of the server is set back,** changes get the time of the latest entry until the clock has passed it, so that they stay in their order.
- F1 writes once a minute that it is running, so after a power failure the gap begins up to a minute early.

### Backfill

Some owners know what an output was before F1 recorded it, or while F1 was not running. Home Assistant does, since it has recorded the home for years. F1 asks them for it, and puts it in where it knows nothing itself.

- **An owner says that it can,** for each object, with [`onHistory`](framework-sdk.md#telling-what-was-before) in the SDK. It only answers. F1 knows what is recorded, what is missing and how long it is kept, so no plugin has to.
- **F1 asks by itself,** once a minute, about every output that is recorded: the time before its first entry, as far back as its policy keeps anything, and each gap that has ended. What ended less than a minute ago waits, since it can still be on its way to where the owner has its history from.
- **What F1 has recorded itself is never changed.** From an answer, it uses only what lies in a time that it knows nothing of. What the answer does not know either stays unknown.
- **F1 remembers what it has asked about,** also after a restart, and does not ask again. That goes for what the owner did not know too.
- **What has been deleted is not fetched again by itself.** The call `fetchAgain` of `f1/history` asks once more about everything that is not known, and that brings back what was deleted too. It is for administrators.
- **An owner is asked about one output at a time.** When it fails, the output is tried again in the next round, after the others. After three failures in a row, the rest of that owner waits for the next round. Other owners are not held up.
- **`f1/history` tells how far it is:** `toFetch` is how many outputs are left and `fetched` how many are done, `waiting` is how many the owner did not get to answer, `fetchedAt` is when everything had last been asked about since F1 started, and `notFetched` has the outputs that could not be fetched, and why. An owner that is not connected is not a failure. It is asked when it is back.
- **An answer can have compacted entries,** for numbers and choices, when the owner has nothing finer. Their `count` is 0, which means that nobody knows how often the value changed. They are compacted further with age as if F1 had made them.
- **It is only history.** No subscription, link or flow hears about an event from before.

### Compacted entries

| Value | A compacted entry holds |
| --- | --- |
| Number | Average weighted by time, minimum and maximum |
| Boolean, choice | How long each value lasted |
| Event | Only the count |
| Text and everything else | Cannot be compacted, only kept or deleted |

All of them have the period, how much of it is known, and the count of changes. A value that did not change for many hours is one entry for all of them. Days begin at midnight where the server is.

### Asking for history

```ts
f1.subscribe("hue/lamp-3:outputs.log", { history: { entries: 100 } });     // or { seconds: 3600 }, and then live
f1.get("hue/sensor-1:outputs.temperature",
  { history: { from: new Date("2026-03-01"), to: new Date("2026-04-01"), maxEntries: 500 } });
```

- **The answer has `entries`, the period `from` and `to`, and `recording`,** which is the policy that applies now, or `off`. `isCut` says that there are older entries in the period that were left out, and `portType` whether it is a state or an event, also when the object is gone.
- An entry is one of three: `{ ts, value }`, `{ ts, missing: true }` when nothing is known from then on, or a compacted one with `ts`, `until`, `known`, `count` and what the table above says.
- The first entry can be from before `from`, since it is what the state was then.
- With `maxEntries`, the server compacts the reply, so that a graph of a year does not fetch every entry. Without it, the limit is 1,000. What cannot be compacted is cut instead, and the latest are kept.
- History and live entries come from one request, so nothing is lost or shown twice between them.
- `from` and `to` are timestamps. The client library also accepts a `Date`.
- A duration such as `seconds` is counted back by the server, so a client with a wrong clock gets the right period.
- **Every approved client can read all history,** also of objects that are gone.
- In the protocol, only `get` has `history`, and the client library puts it together with the live entries. See [the messages](protocol.md#history-in-a-message).

### How much room it takes

`f1/history` has the [debug output](../architecture.md#debug-ports) `_recorded`: a list of every output that is recorded or has history left, with its value group (`number`, `boolean`, `choice`, `text`, `event` or `other`), its policy, how many entries it has, about how many bytes they take, since when, and `expectedBytes`, which is about what they will take when it has been recorded for as long as the policy keeps it. The [History plugin](history.md) shows it.

- **The sizes are estimates,** from the number of entries and the length of their values, and are close to what the file takes. The file also has room that is used again later.
- **What is expected is calculated from how often it has changed until now.** Nothing is expected before there is history of an hour.
- **The value group of an output whose object is gone comes from its history,** and is left out when that does not show it.
- **It is only counted while somebody looks,** and is up to 30 seconds old. The thread of the history counts in short turns, so that saving does not wait for it.

### Deleting it

The object `f1/history` tells how much space history takes and what is wrong with it, such as a full disk. It also tells how far the [backfill](#backfill) is. Its call `delete` removes the history of a port, or of everything on an object, and is for administrators. What is recorded goes on being recorded.

What cannot be saved is kept in memory and tried again. After 100,000 changes, only the latest value of each port is left, with a gap before it.

### Storing it

- History has a SQLite file and a thread of its own. On the thread of the server, saving blocked live updates for up to 80 ms at a time.
- Entries are sent to the thread a few times a second, so a power failure can lose the last second.
- Once an hour, the thread goes through the ports and compacts and deletes what is old enough, one port at a time. Saving and reading go on [in between](../research/core-db-performance.md#compacting-while-saving).
- The storage has its own interface inside the Core DB, so a time-series database could replace it.
- **Compacted entries can lie in a gap.** The entries that F1 has recorded still say that nothing was known, and the compacted ones from an owner are put between them when they are read.
- The times that nobody has to be asked about have a table of their own, and so does the beginning of the history of each event, since "nothing happened" is no entry.
- History is stored under the ID and stays when the object is gone, until its policy deletes it. The object has it again when it returns. An object with a new ID starts with none.

## Performance

Targets on one ordinary computer, compared with a [prototype](../research/core-db-performance.md) and the first working slice, both on a fast one:

| | Target | Prototype | First working slice |
| --- | --- | --- | --- |
| Objects | 100,000 | 100,000 | 100,000 |
| Different open queries | 1,000 | 1,000 | 1,000 |
| Changes to objects and values per second | 10,000 | 145,000 | 50,000 new rooms and names, or 285,000 new values |
| Answering a new query with up to 1,000 matches | Within 10 ms | 0.1 ms, slowest 10 ms, with up to 146 matches | 1 ms with 1,000 matches, slowest 3 ms. 3 ms among 10,000 candidates, slowest 7 ms |
| From a change to the affected queries | Within 10 ms | Under 0.02 ms in 99% of cases, slowest 16 ms | Under 0.07 ms in 99% of cases, slowest 6 ms |

The prototype did not include the network, and its queries also searched values.

**The benchmark is `bun run benchmark`.** It takes about half a minute, and is run when a feature of the Core DB is finished. Each [result](../../framework/core-db/benchmark/results.md) is saved in the repo with the date, the commit and the computer, but not its name. Commit first, so that the result belongs to a commit.

**Every query is registered under its rarest condition.** For "lamps in the kitchen", that is probably the kitchen. A change to an object is checked only against the queries registered under something the object has.

How the cost grows. Nothing depends directly on the total number of objects:

| Operation | Cost | Where |
| --- | --- | --- |
| `get` an object | O(d) | d: depth of the path |
| `get` or `subscribe` to a query | O(c) | c: objects that meet the rarest condition. If the query is already open, only the number of matches |
| `patch` a value | O(d + s) | s: subscribers |
| `patch` types or tags, `set`, or remove an object | O(t + q + s) | t: types and tags of the object. q: queries registered under them |
| `emit` | O(s) | |
| `call` | O(1) | |
| An owner goes offline | O(n × (t + q)) | n: objects of that owner |
| Read history | O(log h + r) | h: entries saved. r: entries returned |

The index needs O(objects × t) memory. The worst cases are a query whose rarest condition is still common, such as all lamps, and many different queries registered under the same condition.
