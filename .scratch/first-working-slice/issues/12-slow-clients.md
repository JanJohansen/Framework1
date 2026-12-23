# 12: Slow clients

**What to build:** A client that reads too slowly, such as a phone with a poor connection, delays nobody else. It gets the latest values when it catches up, and is told if it has missed events.

**Blocked by:** 02

**Status:** ready-for-agent

**Design:** [when a client reads too slowly](../../../docs/protocol.md#when-a-client-reads-too-slowly), [measurements](../../../docs/research/plugin-processes-and-messages.md#a-client-that-reads-too-slowly)

- [ ] The hub stops sending to a client as soon as Bun reports that data is waiting. Bun never drops a message
- [ ] The client gets only the latest value of each state when it catches up, and the last value is always right
- [ ] It gets up to 1,000 waiting events for each subscription. If there were more, the oldest are dropped and `lost` says how many
- [ ] Replies are never dropped
- [ ] A client that has read nothing for 30 seconds is disconnected
- [ ] Another client on the same hub gets everything without noticeable delay in the meantime
- [ ] The SDK tells the author about lost events
- [ ] The tests use a client in a process of its own that stops reading for a while

**To settle:** the SDK design does not say how an author is told about lost events. Suggest something to the owner first.
