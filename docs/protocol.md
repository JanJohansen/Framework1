# Protocol and subscriptions design

Status: draft, 2026-12-23. Being discussed, and nothing here is implemented. It contains only what the project owner has agreed to. What is undecided is listed [at the end](#still-open).

The protocol is how any client talks to the hub: a browser, a plugin server or a small device. It carries the operations of the [Core DB design](core-db.md#operations). Terms are defined in the [glossary](../GLOSSARY.md). The facts behind it are in [plugin processes and messages](research/plugin-processes-and-messages.md) and [small devices](research/small-devices.md).

## Messages

Messages are JSON over WebSocket. Each one is an object with the operation in `op` and a full address. An array holds several messages that are sent together, which is about eight times as fast when there are many.

```json
{ "op": "subscribe", "request": 4, "address": "hue/lamp-3:outputs.on" }
{ "op": "reply", "request": 4, "data": { "value": true, "ts": 1798034701000 } }
{ "op": "patch", "address": "hue/lamp-3", "data": { "outputs": { "on": { "value": false } } } }
```

- **Full addresses, not short numbers.** Numbers would save bytes but hardly any time, and both sides would have to keep a table of them. They can be added later for slow networks.
- **The sender decides whether there is a reply**, by including a `request` number. `get`, `subscribe` and `call` always have one. A change to configuration has one when the page wants to know that it was saved. A plugin that sends measurements leaves it out. An error is reported in any case.

## Start of a connection

```json
{ "op": "hello", "protocol": [1, 2], "name": "hue", "secret": "...", "maxMessage": 4096 }
{ "op": "welcome", "protocol": 2, "time": 1798034700000, "saved": { } }
```

- The client lists the versions of the protocol it knows, and the server picks the newest one that both know. F1 supports the newest version and the one before it.
- A new optional field does not need a new version, because everyone ignores fields they do not know.
- `saved` is [everything saved under the client's name](core-db.md#from-start-to-announced-objects).
- A small device can set a limit for the size of messages with `maxMessage`.

## Setting an input

The sender learns only that the value was passed on. Whether it had an effect is seen on the object. The owner can correct the input, so that a thermostat shows 30 instead of the 90 that someone asked for.

If the owner is not there, the sender gets an error. The value is not saved for later, because a lamp could then turn on hours after someone asked for it. A [link](#links) can exist before the object does, since it gives the input the current value when the object appears.

## Subscriptions

Updates belong to the object, not to the subscription. The hub combines everything a client wants from an object and sends each change once. The client library shares it out to the parts of the program that asked for it.

## When a client reads too slowly

Bun drops messages without telling the client when its limit is reached, so the hub stops sending in time and decides itself what to keep:

| | What is kept |
| --- | --- |
| State | Only the latest value |
| Event | Up to 1,000 for each subscription. Then the oldest are dropped, and the client is told how many |
| Reply, call | Everything. A client that has read nothing for 30 seconds is disconnected |

## When a connection is lost

A client starts again from the beginning: it announces its objects, subscribes again and gets the current values. The server does not remember what the client missed. Missed events can be read from the [history](core-db.md#history) if they are recorded.

A call that was not answered gives the error "result unknown". It is never repeated automatically, because that could open a door twice.

While there is no connection, the client library keeps up to 1,000 values and events and sends them afterwards with their original time. They go into the history if they are recorded. An event older than 10 seconds does not trigger links, so that an old press of a doorbell does not start anything.

## Devices that sleep

A device on a battery can be without a connection nearly all the time, although nothing is wrong. It says how often it normally wakes up, such as every 10 minutes:

- It counts as online until it has missed two of those times, and its objects are not removed while it sleeps.
- The hub keeps the latest value of each of its inputs and delivers it when the device wakes up.
- Calls give an error.

## When a client fails

- The server asks every client every 10 seconds whether it is there, and disconnects it after 30 seconds without an answer. A plugin that hangs is not noticed in any other way.
- F1 restarts the plugins it has started itself: at once, then after 1, 2 and 4 seconds and so on, up to once a minute. The reason is shown in `problems` on the plugin's object.
- Objects are marked offline after 2 seconds, so that a quick restart is not visible. Calls fail immediately in the meantime.

## Links

A link is an object with the type `link@1`, a `from` and a `to`. The hub carries the data across every link, also between two objects with the same owner ([ADR 0005](adr/0005-links-are-objects-carried-by-the-hub.md)).

| Input | Links it can have |
| --- | --- |
| Normal state input | One from a state, or any number from events. The latest value applies |
| Combining state input | Several from states, joined by a rule such as "any is on", "all are on", sum or highest |
| Call | Any number, from events and call-outs |

## Who may connect

Every client must be approved by a user before it can do anything, from the first version:

1. The first time, a client makes a long random secret and saves it. It connects with its name, a description, the secret and a short code, such as `482 913`.
2. It is shown as waiting in the management view, which is part of a plugin. The code is also shown in the browser or in the log of the device, so that the user can see that it is the right one.
3. The user approves it. From then on, the name works only with that secret.
4. The user can withdraw the approval at any time, for example for a lost phone.

- **A plugin that is installed in F1 needs no approval**, because installing it is the approval. A plugin that runs somewhere else asks like any other client.
- **Only a client marked as administrator can approve others.** Otherwise a small approved sensor could let in new clients.
- **The first browser** is approved with a code that F1 writes in its own window at the first start. It becomes an administrator.
- An approved client may do everything else, except act as the owner of someone else's objects. Finer permissions come later.
- Encryption is optional, because it takes a large part of the memory of a small device. Without it, someone listening on the network could copy a secret.

## Still open

- How an object reports errors.
- Several tabs in one browser.
- Whether combining inputs are needed.
- Streams and their formats.
