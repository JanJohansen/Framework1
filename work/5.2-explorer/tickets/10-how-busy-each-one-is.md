# 10: How busy each one is

**What to build:** Each card shows how much traffic the program has right now.

**Blocked by:** 09

**Status:** not started

**Design:** [Programs](../spec.md#programs), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [ ] `client@1` has the on-demand output `_traffic`: messages and bytes per second, from the client and to it
- [ ] Traffic is counted when the messages are written, so a slow client shows what it was really sent
- [ ] Nothing is counted while nobody subscribes to it
- [ ] It changes at most once a second, and not while there is no change
- [ ] A card shows the numbers and a graph of the last 40 seconds, which begins when the view is opened
- [ ] The traffic is no longer subscribed to when the view is closed
- [ ] The benchmark or a measurement shows that counting does not slow the hub down noticeably, and the result is written here
