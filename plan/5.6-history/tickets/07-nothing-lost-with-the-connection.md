# 07: Nothing lost with the connection

**What to build:** What a plugin sends while it has no contact with F1 is kept and recorded afterwards, with its own time.

**Blocked by:** 03

- [ ] The client library keeps up to 1,000 values and events and sends them when the connection is back, as the [protocol](../../../docs/design/protocol.md) says
- [ ] They are in the history with their own time
- [ ] If there were more, the oldest are lost, and the history has a gap
