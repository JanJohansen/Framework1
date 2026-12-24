# 07: Nothing lost with the connection

**What to build:** What a plugin sends while it has no contact with F1 is kept and recorded afterwards, with its own time.

**Blocked by:** 03

- [x] The client library keeps up to 1,000 values and events and sends them when the connection is back, as the [protocol](../../../docs/design/protocol.md) says
- [x] They are in the history with their own time
- [x] If there were more, the oldest are lost, and the history has a gap

**As built:** values that are only produced when somebody needs them are not kept, since nobody can ask for them without contact. Links do not exist yet. The protocol says what they must do with what arrives late.
