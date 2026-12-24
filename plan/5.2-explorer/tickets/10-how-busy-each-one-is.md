# 10: How busy each one is

**What to build:** Each card shows how much traffic the program has right now.

**Blocked by:** 09

**Design:** [Programs](../spec.md#programs), [protocol](../../../docs/design/protocol.md#what-f1-tells-about-a-client)

- [x] `client@1` has the on-demand output `_traffic`: messages and bytes per second, from the client and to it
- [x] Traffic is counted when the messages are written, so a slow client shows what it was really sent
- [x] Nothing is counted while nobody subscribes to it
- [x] It changes at most once a second, and not while there is no change
- [x] A card shows the numbers and a graph of the last 40 seconds, which begins when the view is opened
- [x] The traffic is no longer subscribed to when the view is closed
- [x] The benchmark or a measurement shows that counting does not slow the hub down noticeably, and the result is written here. **Measured** 2026-12-24 on the development computer: the hub needs 49 microseconds for a change that one client sends and another gets, with and without counting. Counting one message takes 0.01 microseconds
