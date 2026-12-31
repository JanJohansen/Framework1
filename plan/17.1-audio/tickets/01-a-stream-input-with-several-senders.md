# 01: A stream input with several senders

**What to build:** an input can declare that it accepts several senders at once, and its owner gets each of them as a stream of its own.

**Blocked by:** None

- [x] The declaration is in the definition of the input, and is described in the [protocol](../../../docs/design/protocol.md#streams) first
- [x] Several clients can send to such an input at the same time, and none gets `busy`
- [x] Several links can lead to it, and the flow editor lets one draw them
- [x] The owner can tell the streams apart, and is told when each is closed
- [x] An input without the declaration works as before, with one sender and `busy`

**As built:** the declaration is `severalSenders: true`. It was not possible to add it to a type that is released, since types that differ in it are in conflict, so `audio.browser@1` has it from the start. When an object is replaced in a flow, all streams to such an input follow. The MCP tool `read_objects` says which inputs accept several senders.
