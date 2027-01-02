# Protocol and subscriptions design

Approved by the project owner, 2026-12-23.

The protocol is how any client talks to the hub: a browser, a plugin server or a small device. It carries the operations of the [Core DB design](core-db.md#operations). Terms are defined in the [glossary](../../GLOSSARY.md). The facts behind it are in [plugin processes and messages](../research/plugin-processes-and-messages.md) and [small devices](../research/small-devices.md).

## Messages

Messages are JSON over WebSocket. Each one is an object with the operation in `op` and a full address. An array holds several messages that are sent together, which is about eight times as fast when there are many.

```json
{ "op": "subscribe", "request": 4, "address": "hue/lamp-3:outputs.on" }
{ "op": "reply", "request": 4, "data": { "value": true, "ts": 1798034701000 } }
{ "op": "patch", "address": "hue/lamp-3", "data": { "outputs": { "on": { "value": false } } } }
```

- **Full addresses, not short numbers.** Numbers would save bytes but hardly any time, and both sides would have to keep a table of them. They can be added later for slow networks.
- **The sender decides whether there is a reply**, by including a `request` number, which it chooses itself. `get`, `subscribe`, `call`, `open` and `ping` always have one. A change to configuration has one when the page wants to know that it was saved. A plugin that sends measurements leaves it out. An error is reported in any case.
- **Messages on one connection arrive in the order they were sent.** The exception is a slow receiver, for which [states are combined](#when-a-client-reads-too-slowly).

### All messages

| `op` | Sent by | Other fields | Reply |
| --- | --- | --- | --- |
| `hello` | Client | `protocol`, `name`, `description`, `secret`, `code`, `adminCode`, `maxMessage`, `wakesEvery` | `waiting` or `welcome` |
| `waiting` | Hub | `disabled`, `refused` | |
| `welcome` | Hub | `protocol`, `time`, `saved` | |
| `get` | Client | `address`, `history` | The data, or with `history` what has been [recorded](core-db.md#asking-for-history) of the output |
| `subscribe` | Client, and hub to owner | `address` | The current data |
| `unsubscribe` | Client, and hub to owner | `address` | |
| `set` | Owner | `address`, `data` | If asked for |
| `patch` | Both | `address`, `data`, `from` | If asked for |
| `emit` | Both | `address`, `data`, `ts` or `age`, `from` | If asked for |
| `call` | Client, and hub to owner | `address`, `data`, `from` | The result |
| `history` | Hub to owner | `address`, `from`, `to` | What the owner knows of the output in that time. See [backfill](#backfill) |
| `open` | Client, and hub to owner | `address`, `formats`, `stream` | The format, and where to connect. See [streams](#streams) |
| `ping` | Client | | Nothing, only that the hub is there |
| `reply` | Both | `request`, and `data` or `error` | |
| `error` | Hub | `about`, `address`, `error` | |
| `lost` | Hub | `address`, `count` | |
| `close` | Hub | `reason` | |

- `from` is the name of the client that caused the message. The hub fills it in, so it cannot be faked.
- `error` is sent when something failed that had no `request` number. `about` is the operation that failed.
- `lost` tells how many events were dropped.
- `close` says why the hub ends the connection. `reason` is one of these, for a program to react to:

| Reason | Means |
| --- | --- |
| `no-common-version` | The client and the hub know no common version of the protocol |
| `invalid-hello` | The first message was not a `hello` with the right form |
| `name-taken` | Another client has the name, or the secret is not the one that was approved |
| `replaced` | [Another connection](#several-connections-with-one-name) with the same name has taken over |

- When a `hello` is refused, an `error` with a text for a person comes just before `close`.
- A reply without anything to tell has `"data": null`. That is the reply to a `set` or `patch` that was accepted, and to a `subscribe` for something that does not exist yet.

### History in a message

```json
{ "op": "get", "request": 5, "address": "hue/lamp-3:outputs.on", "history": { "seconds": 3600 } }
```

- `history` holds `entries`, `seconds` or `from`, and also `to` and `maxEntries` if they are wanted. All of them are numbers, and an empty object asks for everything there is. An entry exactly at `to` is not included, so that periods after each other do not both have it. When `to` is left out or is later than now, the latest entry is included.
- **Everything the hub has handled before the question is in the answer.** The answer can come after messages that were sent later, since reading does not hold up others.
- **A client that wants history and then live entries** sends `subscribe` first, and then `get`. What arrives between the two can also be in the answer. The client library sorts that out, by comparing the time and the value.

### Backfill

The hub asks the owner of an output about a time that F1 [knows nothing of](core-db.md#backfill). It asks only about objects that have `"givesHistory": true`, which the owner sends together with the rest of the object.

```json
{ "op": "history", "request": 7, "address": "hue/lamp-3:outputs.on", "from": 1798034701000, "to": 1798121101000 }
{ "op": "reply", "request": 7, "data": { "entries": [{ "ts": 1798034701000, "value": true }, { "ts": 1798040000000, "missing": true }], "to": 1798077901000 } }
```

- **The entries are those that a [question about history](core-db.md#asking-for-history) is answered with,** in the order of time: `{ ts, value }`, `{ ts, missing: true }`, or a compacted one with `ts`, `until`, `known`, `count` and `average`, `min` and `max`, or `durations`. A missing one can have `until`, when what comes after it is known.
- **A state holds until the next entry.** The first entry therefore says what it was at `from`, if that is known. What is before the first entry is not known.
- **For an event, no entry means that nothing happened.** The owner says with `missing` and `until` where it does not know.
- **`to` in the answer is how far it goes,** when that is not all the way. The hub then asks from there on, so the owner decides how much it finds at a time. It must be after `from`.
- **The error `not-found`** says that the owner has nothing about the output, and it is not asked about that time again. After any other error, the hub asks again later.
- An answer with the wrong form is not used at all, and what is wrong is told in `notFetched` of `f1/history`.

### Errors

```json
{ "op": "reply", "request": 9, "error": { "code": "offline", "message": "hue is not connected" } }
```

A program reacts to `code`, and a person reads `message`.

| Code | Means |
| --- | --- |
| `not-found` | The object, or that part of it, does not exist |
| `offline` | The owner is not connected |
| `not-allowed` | The client may not do this |
| `invalid` | The message has the wrong form |
| `conflict` | It clashes with something that exists, such as a second link to a state input, or cannot be done now, such as disabling the last administrator |
| `not-linked` | An outgoing call has no link |
| `failed` | The owner tried to carry out the call, and it failed |
| `result-unknown` | The connection to the owner was lost during a call |
| `timeout` | The time limit set by the caller has passed. Comes from the caller's own client library |
| `busy` | Another client is already sending to this stream input |
| `no-format` | No common format for a stream. The error lists what is offered |
| `too-large` | A message is larger than the receiver's `maxMessage` |

## Start of a connection

```json
{ "op": "hello", "protocol": [1, 2], "name": "hue", "secret": "...", "maxMessage": 4096 }
{ "op": "welcome", "protocol": 2, "time": 1798034700000, "saved": { } }
```

- The client lists the versions of the protocol it knows, and the server picks the newest one that both know. F1 supports the newest version and the one before it. If there is no common version, the connection is closed with that reason.
- A new optional field does not need a new version, because everyone ignores fields they do not know.
- `saved` is [everything saved under the client's name](core-db.md#from-start-to-announced-objects).
- The hub divides combined messages so that they fit within `maxMessage`.

### Who may connect

Every client must be approved by a user before it can do anything, from the first version:

1. The first time, a client makes a long random secret and saves it. It connects with its name, a description, the secret and a short code, such as `482 913`. The hub answers `waiting`, and the connection stays open. Anything else it sends is answered with `not-allowed`, except `ping`.
2. It is shown as waiting in the admin plugin. The code is also shown in the browser or in the log of the device, so that the user can see that it is the right one.
3. The user approves it, and the hub sends `welcome`. Or the user [refuses it](#refusing-a-client). From then on, the name works only with that secret.
4. The user can [disable the client or withdraw its approval](#disabling-a-client-and-revoking-its-approval) at any time, for example for a lost phone.

- **A plugin that is installed in F1 needs no approval**, because installing it is the approval. A plugin that runs somewhere else asks like any other client.
- **Only an administrator can approve others**, and only while it is not disabled itself. Otherwise a small approved sensor could let in new clients.
- **The first browser becomes an administrator without a code,** when no client is an administrator, as the owner decided 2027-01-01. An administrator that is offline or disabled counts, so it only happens on a new installation. F1 writes in the log which browser it was. Whoever opens a new installation first administrates it, so it is opened right after it has been started.
- **An administrator code** is entered in a waiting browser, works once and expires after 10 minutes. The command `bun run administrator-code` on the computer where F1 runs prints one, which replaces the one before, and F1 writes this command in the log at each start. The page that waits shows the same command. In a container, it begins with `docker compose exec f1`. When a browser waits and only other programs are administrators, F1 writes a code in the terminal by itself, and a new one only when the last can no longer be used. The code is the way back in if the only administrator is lost or the admin plugin does not work.
- **The administrator code is sent in a second `hello`** on the connection that waits, in `adminCode`. The answer is `welcome`, or an `error` with `not-allowed`, and the client then still waits. A code is worthless after 10 wrong attempts, from whatever client, so that it cannot be found by trying. Somebody on the home network can therefore spoil a code, but not get in.
- **A client that waits is not saved.** If it disconnects, it is forgotten and its name is free. All connections with the same name and secret wait together and are approved together. The page of F1 connects again by itself when the contact is lost while it waits, for example because F1 was restarted.
- **The name of an installed plugin is reserved for it**, also while the plugin is not running. Each [instance](framework-and-apps.md#several-instances-of-a-plugin) of a plugin has a name of its own, and is a client like the plugin itself.
- **A client cannot have a name that F1 uses for its own objects:** `f1`, `type`, `value-type`, `client`, `plugin`, `policy` and `IDX`.
- An approved client may do everything else, except act as the owner of someone else's objects. Finer permissions come later.
- **A page from another website cannot connect.** A browser lets any website open a WebSocket to F1, but tells where the page came from. The hub lets in only the page that F1 serves itself. Its address must be an IP address, `localhost`, or the name of the computer that F1 runs on, alone or with `.local`. The owner of a website can make any other name lead to F1.
- **Large files go over HTTP and not through the protocol.** Only [backups](backup.md#files-to-and-from-the-browser) do. An administrator first makes a call with a random key, and the key is then a part of the address, works once, and only for a minute.
- **The server accepts connections from the home network.** Only the computer itself can use the page of `bun run dev`.
- Encryption is optional, because it takes a large part of the memory of a small device. Without it, someone listening on the network could copy a secret.

Each approved client is a persistent object, such as `client/kitchen-tablet`, with the type `client@1`. F1 owns it. It shows whether the client is waiting, which role it has, in `role`, and how many connections it has, and `code` while it waits. `lastConnected` says when it last connected or disconnected, and `networkAddress` from where on the network, so that one that is not used can be recognised. The output `disabled` tells whether it has been shut out. F1 saves only a hash of each secret.

It also has seven calls, so the admin plugin needs nothing special in the core:

| Call | Arguments | Refused when |
| --- | --- | --- |
| `approve` | `role` and `name`, optional. Without a role, it becomes a [guest](roles.md) | The client is not waiting |
| `setRefused` | `value` | With `true`, the client is not waiting, or is refused already. With `false`, it is not refused |
| `rename` | `name` | The client is not approved |
| `setRole` | `role`, such as `role/developer` | The client is not approved, there is no such role, or it is the last administrator and would stop being one |
| `setAdministrator` | `value`. For programs from before there were roles | As `setRole` |
| `setDisabled` | `value` | The client is not approved, or it is the last administrator |
| `withdraw` | None | The client is not approved, or it is the last administrator |

- **They are calls and not inputs**, because whoever asks must learn at once whether it was refused. An input tells only that the value was passed on.
- **Only an administrator that is not disabled may make them.** Everyone else gets `not-allowed`. What cannot be done now gives `conflict`, with a text that a page can show.
- **The last administrator** is the only approved administrator that is not disabled. For a browser, only other browsers count, since a program that is an administrator, such as an [AI agent](mcp.md), approves nobody. Whether it is connected does not matter.
- **The client object of an installed plugin refuses them all**, with `conflict`. [Its plugin is disabled instead](../architecture.md#disabling-a-plugin).
- Everything is saved before the caller gets the answer.

### What a client is called

The owner asked for names that say which tablet or phone a client is, 2026-12-28.

- **An administrator gives it a name,** such as "Kitchen tablet", when it is approved or later with `rename`. It is the `name` of the client object, so every view can show it. An empty one takes it away.
- **Its own name stays,** such as `browser-59b8`, which is in its ID and which the approval belongs to. Nothing has to be approved again.
- **Without a name, a browser is shown by its description,** such as "SM-X200, Chrome" or "Windows, Edge". The page makes it from what the browser tells, and sends it each time it connects. Chrome and Edge tell the model mostly on Android, and only over HTTPS.

### What F1 tells about a client

Besides the outputs above, the client object has some that show what the client does. They are for the [Explorer](explorer.md), but any client can read them. F1 makes them, and neither the client nor a plugin can change them.

| Output | Holds |
| --- | --- |
| `type` | `plugin`, `browser` or `device`. An installed plugin is known, a browser always says which page it comes from, and everything else is a device. It is only for showing, and gives no access |
| `_subscriptions` | A list of the addresses that the client subscribes to, queries included |
| `_traffic` | Messages and bytes per second, from the client and to it |
| `_requests` | A list of the inputs and calls that the client has used, each with its address and when it last did. Not the values |

- **The last three are on-demand [debug ports](../architecture.md#debug-ports).** The hub answers for them itself, by [the same rules](#subscriptions) as any other owner. Each changes at most once a second, and only when there is something new.
- **All connections of a client count together**, since all tabs of a browser are one client. A client that is not connected has none of the three.
- **Traffic is counted when the messages are written**, and only while somebody subscribes to it. Bytes are the length of the text of the messages.
- **Requests are noted all the time**, when F1 has accepted them. One that F1 refuses is not noted. F1 keeps the 1,000 addresses that the client has used most recently, and forgets them when its last connection ends.

### Refusing a client

An administrator can refuse a client that waits, as the owner decided 2026-12-31. Otherwise it goes on asking as long as it is there.

- **It is refused until an administrator lets it ask again**, also when it comes back and when F1 is started again. Its object is therefore saved, with `waiting` and `refused` both `true`. The output `refused` is missing for all others.
- **It is told so** with another `waiting`, which has the field `refused: true`, on the same connection. It keeps the connection, so that it goes on by itself if it may ask again, and it can do nothing meanwhile.
- **Nobody is asked about it any more.** Admin does not count it among those that wait, and has the refused ones in a list below the clients.
- **When it may ask again,** one that is connected waits as a new client with its code. One that is not connected is forgotten.
- **An administrator code still lets it in,** so that nobody can be locked out of F1 by mistake.
- **What is refused is the name,** whatever the secret is. A client can therefore ask again under another name, as a browser does when its saved data has been deleted. Refusing ends the asking of a device that means no harm, and what protects F1 is that nobody gets in without an approval.

### Disabling a client and revoking its approval

Disabling shuts a client out for a while, and revoking its approval removes it. Revoking is one step, as the owner decided 2026-12-27. Since it cannot be undone, a page asks first. F1 never revokes an approval by itself.

- **Both end the connections of the client** without the message `close`, so its SDK connects again by itself, and then waits. An administrator that does it to itself gets the answer first.
- **A client whose approval was revoked is new**, and waits for approval with its code when it connects again.
- **`waiting` has the field `disabled: true`** when that is the reason. The hub sends `welcome` on the same connection as soon as the client is enabled, so nothing has to be done on the device.
- **A disabled client is not among those that wait for approval**, and `waiting` on its object stays `false`.
- **The administrator code also enables a disabled client**, since it is the way back in.
- **The objects of a disabled client** go offline and are removed as after a [lost connection](#when-a-client-fails). Those of a client whose approval was revoked are removed at once, and its secret is forgotten.

### Several connections with one name

A client can connect several times with the same name and secret. All tabs in one browser are the same client, and nobody needs to tell them apart.

Only one connection can own the objects of a name, because the hub must know where to send a call. It is the latest one that announced an object. The one before is closed with the reason `replaced`, and does not connect again by itself. A plugin that restarts can therefore take over at once, even if the old connection has not been closed yet.

## Subscriptions

**Updates belong to the object, not to the subscription.** The hub combines everything a client wants from an object and sends each change once, as a `patch` or an `emit` with the address of the object or event. The client library shares it out to the parts of the program that asked for it.

The log example from the [architecture document](../architecture.md#subscriptions-and-fan-out), as messages:

```json
{ "op": "subscribe", "request": 7, "address": "flow/script-1:outputs.log" }     browser to hub
{ "op": "subscribe", "request": 31, "address": "flow/script-1:outputs.log" }    hub to owner
{ "op": "emit", "address": "flow/script-1:outputs.log", "data": "Started" }     owner to hub, and hub to browser
{ "op": "unsubscribe", "address": "flow/script-1:outputs.log" }                 when the last panel has closed
```

- **The owner is asked only when it matters:** for events and on-demand states. Everything else is already at the server. The hub asks once, however many clients subscribe.
- **The hub asks for a whole output**, such as `outputs.power`, also when a client only wants `outputs.power.value`. It asks when the output is marked `onDemand`, and when the object does not have it but it can be an event, because its type says so or because nothing is known about it. If it turns out to be a state that is always sent, the hub cancels.
- **The reply to the client waits until the owner has answered.** The owner answers with the latest value of an on-demand state, and with `null` for an event. If the owner disappears first, the client gets what is known. Messages from others are not delayed, and an event that arrives in the meantime is passed on.
- **An answer from the owner is the whole value.** If the owner has been away, subscribers still have the value from before, so what is gone from it is removed for them too.
- **`get` does not ask the owner.** It gives the value of an on-demand state only while somebody subscribes to it.
- **A subscription to a whole object does not include its events or its on-demand values.** They have to be subscribed to by their own address. Otherwise, opening an object in the Explorer would start everything it can produce.
- **Cancelling happens at once**, when the last one that needs the data is gone.
- **An object that disappears** is a patch with `"data": null`. The subscription stays, and the object is sent again if it returns.
- **The client library keeps the latest value** of what it subscribes to, and gives it to a new part of the program at once.

### When a client reads too slowly

Bun drops messages without telling the client when its limit is reached, so the hub stops sending in time and decides itself what to keep:

| | What is kept |
| --- | --- |
| State | Only the latest value |
| Event | Up to 1,000 for each subscription. Then the oldest are dropped, and the client is told how many with `lost` |
| Reply, call | Everything. A client that has read nothing for 30 seconds is disconnected |

- **The hub stops as soon as Bun reports that data is waiting**, and goes on when Bun says that the client has caught up.
- **The changes to one object are combined.** Usually that gives one patch. If a part was removed and then made again, it gives two, with the removal first, so that nothing old is left in the new part.
- **What others ask of an owner is combined for each input**, so that the latest value of each arrives. It is never combined with the changes that the owner gets because it subscribes to its own object. The configuration is always sent as a whole, so only the latest is kept.
- **A reply keeps its place.** It holds the data of its moment, so a change that comes after it is never combined with one from before it.
- `lost` is sent just before the first event that is left. The program can therefore tell where the gap is, and the SDK [tells the author](framework-sdk.md#using-the-objects-of-others).
- A client that reads slowly but steadily is not disconnected, even if it has not come to the ping yet. One that only sends is, because that does not show that it reads.

## Inputs, calls and errors on objects

**Setting an input.** The sender learns only that the value was passed on. Whether it had an effect is seen on the object. The owner can correct the input, so that a thermostat shows 30 instead of the 90 that someone asked for.

```json
{ "op": "patch", "request": 5, "address": "hue/lamp-3", "data": { "inputs": { "on": { "value": true } } } }      client to hub
{ "op": "patch", "address": "hue/lamp-3", "data": { "inputs": { "on": { "value": true } } }, "from": "browser-7f3a" }   hub to owner
```

- **An object shows which inputs it has right now**, such as `inputs: { on: {} }`. Its types can describe more. The owner adds and removes them, so a lamp without contact can have none. Setting one that is not there gives `not-found`.
- **A patch with several inputs is accepted or refused as a whole.**
- **The same value is passed on each time somebody asks for it.** The input holds what was last asked for, and the lamp may have been turned off at the wall since then.
- **F1 sets the timestamp**, so that the clock of the sender does not matter.
- **The owner always gets whole values.** A patch can hold only a part of one, such as the red of a colour, and the hub then adds the rest from what the input already had.
- **What the owner writes to its own inputs is not passed on.** That is how it corrects them.
- **Nothing is asked again when an object is announced again.** Its inputs keep their values, and a restart of the owner changes nothing in the home.

If the owner is not there, the sender gets an error. The value is not saved for later, because a lamp could then turn on hours after someone asked for it. A [link](#links) can exist before the object does, since it gives the input the current value when the object appears.

**Configuration.** An administrator changes it with a patch, also when the owner is not there. The owner is told in a patch with `from`:

```json
{ "op": "patch", "address": "hue/lamp-3", "data": { "config": { "transition": 2, "token": "abc" } }, "from": "browser-7f3a" }
```

- **The owner gets it when it has announced the object**, when it has changed the types or the definition, and after each change. Nothing is sent for an object that has no configuration, but an empty one is when the last of it has been removed.
- **It is always the whole configuration**, with the defaults filled in. A small device therefore needs neither the definitions nor what it was told before.
- **Only the owner gets the text of a secret field.** Everybody else sees `{ "set": true }`, and so does the owner when it reads its object. What was set before the field was described as secret is hidden from then on. A secret field cannot have a default, since everybody can read a description.

**Calling.** The hub passes the call on with a number of its own, and returns the result. It sets no time limit of its own, because some calls take long. If the owner disappears, the caller gets `result-unknown`. A call is never repeated automatically, because that could open a door twice.

- **An object shows which calls it has right now** in `calls`, as with inputs. Its types and its own definition can describe them: a description, named arguments with a value type each, which can be optional, and the value type of the result. Two different descriptions of one call are refused with `conflict`.
- **The errors tell whether anything can have happened.** With `not-found`, `offline`, `not-allowed`, `invalid` and `conflict`, the call was not carried out. `failed` means that the owner tried. After `result-unknown` and `timeout`, nobody knows. A caller that loses its own connection during a call gets `result-unknown` too, from its client library.
- **Messages from others are not delayed** while the hub waits for the result.
- **F1 answers calls on its own objects**, such as those on `client@1`, by the same rules.

### Calls that are for administrators

The description of a call can have an [`accessLevel`](access-control.md#access-levels): `use`, `change` or `administer`. Without one, it needs Use. The hub refuses a call with `not-allowed` when the role of the client has a lower level on the object, before the owner hears of it. For an object that the role has None on, the answer is `not-found`.

- **A link is checked as its owner,** and can never make a call that needs Administer.
- **`forAdministrators: true`** is from before there were roles, and means `administer`.
- Most calls on the objects of F1 itself, such as those on `client@1`, need Administer.

### Time limits

The caller can set a time limit in milliseconds with the argument `f1Timeout`:

```ts
await f1.call("hue/lamp-3:calls.blink", { times: 3, f1Timeout: 5000 });
```

- The client library of the caller stops waiting after that time, with the error `timeout`, and ignores a later reply.
- The owner receives `f1Timeout` with the other arguments, so it knows how long the caller waits and can give up too. F1 does not stop it, so after a `timeout` the caller cannot know whether the call had an effect.
- Argument names that begin with `f1` are reserved, so that they never clash with the arguments of a type.

**The `error` output.** Every object has a state output called `error`. It is an array of strings, like types and tags, and it is empty when nothing is wrong:

```ts
f1.patch("hue/lamp-3", { outputs: { error: { value: ["Brightness: 90 is above the highest value, 30"] } } });
f1.patch("hue/lamp-3", { outputs: { error: { value: [] } } });   // solved
```

- It is a normal state. It can be recorded, shown, and linked to something that sends a notification.
- No type mentions it, and `describe` of the SDK lists it last among the outputs of every object, so the Explorer, flows, agents and scripts find it as any other output.
- A text should say which part of the object it is about, since it has no separate field for that.
- The name `error` is reserved, so a type cannot define an output with that name.

**The plugin's own object** is owned by F1, but the plugin knows best what is wrong. A connected plugin may therefore set the outputs of its own plugin object, such as "No answer from 10.0.0.5". The plugin can change nothing else on the object, and its outputs there cannot be on demand. The outputs `ui`, the address of its [finished UI](../architecture.md#disabling-a-plugin), and `disabled` are set by F1 alone.

**F1 and the plugin both say what is wrong with it**, in the same `error`, and neither can remove what the other has said:

- **The texts of F1 come first**, such as that the UI could not be compiled, or why the process has stopped. The hub adds them to what the plugin sends, so the plugin needs to know nothing about them.
- **When the process stops or is started again, the texts of the plugin are removed**, since they were about a process that is gone.

## When a connection is lost

A client starts again from the beginning: it announces its objects, subscribes again and gets the current values. The client library tries at once, then after 1, 2 and 4 seconds, and then every 5 seconds. The server does not remember what the client missed. Missed events can be read from the [history](core-db.md#history) if they are recorded.

While there is no connection, the client library keeps up to 1,000 values and events and sends them afterwards with their original time. They go into the history if they are recorded. An event older than 10 seconds does not trigger links, so that an old press of a doorbell does not start anything. Of the values, a link carries only the one that is current in the end, so that a lamp does not blink through all that has happened.

- **An object with something to tell is first announced as it was when the contact was lost**, then come its changes and events in order, and then the object as it is now. F1 so sees by itself that nothing is missing in between, also if it has been restarted meanwhile. All of it is kept until F1 has answered, and sent again if the contact is lost before.
- **If there were more than 1,000, the oldest are lost**, and nothing is known of those outputs from the first that was lost until the last that was.
- **What has no time from its author gets the one when it was sent**, corrected with the `time` in `welcome` if the clock of the client is wrong.
- **What is only produced when somebody needs it is not kept**, since the hub needs nothing while it is away. This is so for an [on-demand value](framework-sdk.md#events-and-on-demand-values), and for an event that nobody had asked for when the contact was lost.

### When a client fails

- The hub sends a WebSocket ping to every client every 10 seconds, and disconnects it after 30 seconds without an answer. A plugin that hangs is not noticed in any other way.
- **The client library also checks that the hub is there**, because a network can disappear without the connection being closed, such as when a phone loses its Wi-Fi, and a browser does not tell a page about the pings of the hub. It checks every 5 seconds, and sends the message `ping` when nothing has arrived since the check before. When three checks in a row have found nothing, after 15 to 20 seconds, the connection counts as lost.
- F1 restarts the plugins it has started itself, and first stops one that hangs. It restarts at once, then after 1, 2 and 4 seconds and so on, up to once a minute. A plugin that has been connected for a minute starts from the beginning of that list the next time. The reason is shown in the `error` output of the plugin's object, and is removed when the plugin is connected again.
- A plugin that F1 has started also counts as hanging when its process has been without a connection for 30 seconds.
- Objects are marked offline after 2 seconds, so that a quick restart is not visible. This also applies to an object that the owner does not announce when it returns. One that the owner removed in the meantime is removed when the connection is back, because the client library remembers it. Calls fail immediately in the meantime.

### Devices that sleep

A device on a battery can be without a connection nearly all the time, although nothing is wrong. It says in `hello` how often it normally wakes up, in milliseconds, such as `"wakesEvery": 600000`:

- It counts as online until it has missed two of those times, and its objects are not removed while it sleeps.
- The hub keeps the latest value of each of its inputs and delivers it when the device wakes up.
- Calls give an error.

## Links

A link is an object, and the hub carries the data across every link, also between two objects with the same owner ([ADR 0005](../decisions/0005-links-are-objects-carried-by-the-hub.md)).

```ts
{
  id: "flow/link-17",
  type: ["link@1"],
  from: "hue/switch-1:outputs.pressed",
  to: "hue/lamp-3:calls.blink",
  tags: { links: ["hue/switch-1", "hue/lamp-3"] },
  persist: true,
}
```

- **Any client can create links** under its own name. The flow engine makes those of its flows from their [flow graphs](flows.md#what-a-flow-is).
- **`from` and `to` cannot be changed.** Another link is a new object.
- **The tag `links` holds the IDs of both objects**, so that a normal query finds everything that is linked to a lamp. F1 adds it. If queries can later search `from` and `to` directly, the tag is no longer needed.
- **The output `value` is what the link carried last.** F1 sets it, together with `error`.
- **A link gives its input the value of a state when that is another one than it carried last.** A new link therefore gives it at once. After a restart of F1, of an owner or of a connection, nothing is repeated, and what was missed is given when the input is there again.
- **Of several values that arrive together, only the last is given,** and an event that is older than 10 seconds starts nothing.
- **What can be linked** is decided by [one function](flows.md#which-ports-can-be-linked). A link that cannot carry stays, and its `error` says why.
- **The owner can disable a link** with the output `disabled`, the only one that it sets itself. The link then carries nothing. Afterwards it gives its input the value of a state if that is another one than it carried last.
- **A link works also while its owner is away,** but not when the owner is disabled or no longer installed.
- **A link stays when one of its objects disappears.** The hub sets the `error` output of the link. This is an exception to the rule that only the owner sets outputs, because only the hub knows whether a link works.
- **A link counts as a subscriber**, so the source sends events and on-demand values as long as the link exists.

| Input | Links it can have |
| --- | --- |
| State | One from a state, or any number from events. The latest value applies |
| Call | Any number, from events and, when they are built, outgoing calls |
| Stream | One, or any number when the input [accepts several senders](#a-stream-input-with-several-senders) |

An outgoing call has exactly one link. A second one is refused with `conflict`. Of two links from states to the same input, the first counts, and the other has an `error`.

**Loops.** Objects can be linked in a loop, such as a lamp and a node that follow each other. One that comes to rest is fine. A link in a loop that carries more than 100 times in a second is stopped, and its `error` says so. It starts again when it is announced again.

- If the source of a state goes offline, the input keeps its last value.
- A linked input can also be set by hand. That value applies until the link delivers a new one.
- An input does not combine values from several states. That is a job for nodes in a flow, such as "any", "all" and "sum", with one input for each source.

## Streams

Every open stream has a WebSocket connection of its own, so that a slow video cannot delay a light switch. Data passes through the hub, but not through the Core DB.

```json
{ "op": "open", "request": 12, "address": "camera/door:outputs.video", "formats": [{ "video": "h264", "audio": "aac", "height": 720 }] }
{ "op": "reply", "request": 12, "data": { "format": { "video": "h264", "audio": "aac", "height": 720 }, "stream": "/f1/stream/8f3a..." } }
```

1. The receiver reads on the object which formats are offered, and sends the ones it can use, with the best first.
2. The hub chooses the first one that the source offers. A wanted format can leave out what makes no difference: `{ "audio": "pcm-s16" }` fits what is offered with any sample rate, and what is offered then decides. Without a list, the receiver takes the first that is offered. If the source is not already sending it, the hub sends `open` to the owner, with an address in `stream` where it should deliver the data.
3. The receiver gets the chosen format and an address of its own. Each address works for one connection and expires after 10 seconds if it is not used. Nobody can guess it. It is below `/f1`, so that whatever passes the hub on, such as a proxy, passes the streams on too.
4. A receiver leaves by closing its connection. When the last one has left, the hub closes the connection to the owner, which then stops.

- **Receivers with the same format share one stream from the source.** Another format is a separate stream.
- **F1 never converts a stream.** A plugin can do it, with a stream input and a stream output. The hub only compares format descriptions, and does not understand them.
- **Sound and picture that belong together are one stream**, and its format describes both. A camera that also offers the sound alone has a second output for it.
- **If the source disappears**, the connection is closed, and the receiver opens the stream again when the object is back online.

**Sending to an object** works the same way. A client opens `speaker/kitchen:inputs.audio` with the formats it can deliver, and gets an address to send to. The object is the receiver here, so it is the input that can leave out what makes no difference, and it gets the format of the sender. A stream input has one sender at a time, and others get `busy`, unless it [accepts several](#a-stream-input-with-several-senders). Mixing sound is a job for a node or a plugin. On a link between two streams, the hub chooses the first format that the receiver accepts and the source offers. The hub opens the stream itself when both ends are there, and again a second after it has ended. Nothing is kept as the value of a stream input, so one that is set to a value refuses it with `invalid`.

### A stream input with several senders

The definition of a stream input can have `severalSenders: true`, such as that of a speaker that mixes what it gets:

```json
{ "inputs": { "announcement": { "portType": "stream", "valueType": "audio@1", "severalSenders": true } } }
```

- **Any number of clients and links can send to it at the same time,** and none gets `busy`.
- **Each sender is a stream of its own.** The hub sends one `open` to the owner for each, with its own address in `stream` and its own format. It neither mixes nor orders them.
- **The owner is told when each is closed,** since each has its own connection. The others go on.
- **Only a stream input can have it.** On any other port, the definition is refused with `invalid`.
- **It is part of what the port is,** so an object whose types differ in it is refused with `conflict`, and a type that has been released gets a new version.

### Pieces of a stream

Each binary message is one piece. It starts with 9 bytes, followed by the content:

| Bytes | Contains |
| --- | --- |
| 1 | Marks: *can start here* (1), *start data* (2) and *end* (4) |
| 8 | Timestamp in milliseconds since 1970, as a 64-bit floating-point number, big-endian |

- **Can start here.** In a compressed video, most pictures only describe what has changed. A new receiver starts at a marked piece. For a slow receiver, the hub drops data until the next marked piece.
- **Start data** is what a receiver needs before anything else, such as the settings of a decoder. The hub keeps it and sends it first to every new receiver.
- **End** says that nothing more belongs to the piece, such as when somebody has let go of the button and finished speaking. The stream stays open, and the content can be empty. A slow receiver gets the mark even when it has missed what came before.
- **The timestamp** is when the piece was recorded. It shows how far behind a receiver is, and lets data from different sources be compared.
- **A stream that must be complete**, such as a file, has `complete: true` in its format. What waits for a slow receiver is kept, up to 64 MB, and one that is slower still is disconnected, instead of getting a file with holes. It also gets everything when the source has finished.
