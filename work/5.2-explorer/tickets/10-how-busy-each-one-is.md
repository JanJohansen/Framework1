# 10: How busy each one is

**What to build:** Each card shows how much traffic the program has right now.

**Blocked by:** 09

**Status:** Done (benchmark open, see below)

**Design:** [Programs](../spec.md#programs), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [x] `client@1` has the on-demand output `_traffic`: messages and bytes per second, from the client and to it
- [x] Traffic is counted when the messages are written, so a slow client shows what it was really sent
- [x] Nothing is counted while nobody subscribes to it
- [x] It changes at most once a second, and not while there is no change
- [x] A card shows the numbers and a graph of the last 40 seconds, which begins when the view is opened
- [x] The traffic is no longer subscribed to when the view is closed
- [ ] The benchmark or a measurement shows that counting does not slow the hub down noticeably, and the result is written here. Not measured yet: the count is one Map lookup and two additions per message; no timing was taken.
