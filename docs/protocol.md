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

## When a client fails

- The server asks every client every 10 seconds whether it is there, and disconnects it after 30 seconds without an answer. A plugin that hangs is not noticed in any other way.
- F1 restarts the plugins it has started itself: at once, then after 1, 2 and 4 seconds and so on, up to once a minute. The reason is shown in `problems` on the plugin's object.
- Objects are marked offline after 2 seconds, so that a quick restart is not visible. Calls fail immediately in the meantime.

## Links

A link is an object with the type `link@1`, a `from` and a `to`. The hub carries the data across it ([ADR 0005](adr/0005-links-are-objects-carried-by-the-hub.md)).

| Input | Links it can have |
| --- | --- |
| Normal state input | One from a state, or any number from events. The latest value applies |
| Combining state input | Several from states, joined by a rule such as "any is on", "all are on", sum or highest |
| Call | Any number, from events and call-outs |

## Who may connect

- Every client must be approved by a user before it can do anything, from the first version. A client identifies itself and asks, and the user approves it in a management view.
- An approval is valid only for that client's name.
- An approved client may do everything, except act as the owner of someone else's objects. Finer permissions come later.
- Encryption is optional, because it takes a large part of the memory of a small device.

## Still open

- What the sender of an input value learns, and how an object reports errors.
- How a client identifies itself, who approves the first one, and several tabs in one browser.
- The first messages of a connection, and versions of the protocol.
- How flows create links, and how combining works in detail.
- Values and events from the time without a connection, and devices that sleep.
- Streams and their formats.
