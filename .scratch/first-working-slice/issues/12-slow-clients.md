# 12: Slow clients

**What to build:** A client that reads too slowly, such as a phone with a poor connection, delays nobody else. It gets the latest values when it catches up, and is told if it has missed events.

**Blocked by:** 02

**Status:** done

**Design:** [when a client reads too slowly](../../../docs/protocol.md#when-a-client-reads-too-slowly), [measurements](../../../docs/research/plugin-processes-and-messages.md#a-client-that-reads-too-slowly)

- [x] The hub stops sending to a client as soon as Bun reports that data is waiting. Bun never drops a message
- [x] The client gets only the latest value of each state when it catches up, and the last value is always right
- [x] It gets up to 1,000 waiting events for each subscription. If there were more, the oldest are dropped and `lost` says how many
- [x] Replies are never dropped
- [x] A client that has read nothing for 30 seconds is disconnected
- [x] Another client on the same hub gets everything without noticeable delay in the meantime
- [x] The SDK tells the author about lost events
- [x] The tests use a client in a process of its own that stops reading for a while

## Comments

Built 2026-12-23. The tests are in `packages/test-hub/test/slow-clients.test.ts`.

The owner chose how an author is told about lost events: with `onLost` on the subscription, next to `onEvent`. Without a listener, a warning is written to the console.

Combining the changes to one object was also compared with applying them one at a time, for 200,000 random series of changes. The result was the same every time.

Settled while building, and recorded in the protocol design:

- Changes to one object become at most two patches, with what was removed first.
- A change is never combined with one from before a waiting reply.
- A client that reads slowly but steadily is not disconnected.
