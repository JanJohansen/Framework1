# 01: A stream input with several senders

**What to build:** an input can declare that it accepts several senders at once, and its owner gets each of them as a stream of its own.

**Blocked by:** None

- [ ] The declaration is in the definition of the input, and is described in the [protocol](../../../docs/design/protocol.md#streams) first
- [ ] Several clients can send to such an input at the same time, and none gets `busy`
- [ ] Several links can lead to it, and the flow editor lets one draw them
- [ ] The owner can tell the streams apart, and is told when each is closed
- [ ] An input without the declaration works as before, with one sender and `busy`
