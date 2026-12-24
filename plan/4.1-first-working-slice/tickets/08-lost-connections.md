# 08: Lost connections

**What to build:** A client that loses its connection comes back by itself, and the author does nothing. Others can see that its objects are offline in the meantime, with their last values.

**Blocked by:** 02, 04

**Design:** [when a connection is lost](../../../docs/design/protocol.md#when-a-connection-is-lost), [several connections with one name](../../../docs/design/protocol.md#several-connections-with-one-name), [how long things exist](../../../docs/design/core-db.md#how-long-things-exist)

- [x] The SDK connects again, announces its objects with their latest values and renews its subscriptions
- [x] `f1.connection` and `f1.onConnection` tell whether the client is connecting, waiting or connected
- [x] Objects are marked offline 2 seconds after their owner has gone, and keep their values. A quicker restart is not visible
- [x] Objects that are not persistent are removed after five minutes offline
- [x] Queries for online or offline objects follow these changes
- [x] If an owner returns while somebody subscribes to its events or on-demand values, the hub asks it again, and data flows without anyone doing anything
- [x] When two connections with the same name announce objects, the latest one owns them. The earlier is closed with the reason `replaced` and does not connect again by itself
- [x] The hub pings each client every 10 seconds and disconnects it after 30 seconds without an answer. This is tested with a client that hangs in a process of its own
- [x] The test hub can use shorter times, so that no test waits for the real ones

**Settled by the project owner on 2026-12-23:** the SDK tries to connect again at once, then after 1, 2 and 4 seconds, and then every 5 seconds.

## Comments

Built 2026-12-23. The tests are `reconnecting` and `vue` in `packages/test-hub/test`, and `program` in `plugins/home-assistant/test`.

It was also tried in Edge with a made-up Home Assistant. F1 was stopped and started while the page was open, and the page showed the new state of a lamp without being reloaded. When the saved data had been deleted, the page showed the waiting screen again, and the lamps after a new approval.

Settled while building, and recorded in the design documents:

- `f1.connection` can also be `closed`, for a connection that does not come back.
- A value that is announced again unchanged keeps its timestamp.
- An object that its owner does not announce again when it returns is marked offline like the others.

To know in later tickets:

- **09:** the page keeps its last values while the connection is lost, but does not say so yet. `useF1().connection` is reactive and can be used for it.
- **09:** a plugin whose connection is `closed` has to end by itself, and the Home Assistant plugin does.
- **A page only notices a lost connection when the computer tells it.** If the server loses its power or the network disappears without a word, a page that only listens can look connected for a long time. The hub sends pings, but a browser does not show them to the page. The design has nothing for this yet.
- If the hub refuses a change to an object, the SDK still remembers it, and the whole object is then refused when it is announced again. The author is told both times.
