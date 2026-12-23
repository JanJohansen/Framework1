# 08: Lost connections

**What to build:** A client that loses its connection comes back by itself, and the author does nothing. Others can see that its objects are offline in the meantime, with their last values.

**Blocked by:** 02, 04

**Status:** ready-for-agent

**Design:** [when a connection is lost](../../../docs/protocol.md#when-a-connection-is-lost), [several connections with one name](../../../docs/protocol.md#several-connections-with-one-name), [how long things exist](../../../docs/core-db.md#how-long-things-exist)

- [ ] The SDK connects again, announces its objects with their latest values and renews its subscriptions
- [ ] `f1.connection` and `f1.onConnection` tell whether the client is connecting, waiting or connected
- [ ] Objects are marked offline 2 seconds after their owner has gone, and keep their values. A quicker restart is not visible
- [ ] Objects that are not persistent are removed after five minutes offline
- [ ] Queries for online or offline objects follow these changes
- [ ] If an owner returns while somebody subscribes to its events or on-demand values, the hub asks it again, and data flows without anyone doing anything
- [ ] When two connections with the same name announce objects, the latest one owns them. The earlier is closed with the reason `replaced` and does not connect again by itself
- [ ] The hub pings each client every 10 seconds and disconnects it after 30 seconds without an answer. This is tested with a client that hangs in a process of its own
- [ ] The test hub can use shorter times, so that no test waits for the real ones

**To settle:** the design does not say how often the SDK tries to connect again. Suggest something to the owner first.
