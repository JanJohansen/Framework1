# 02: A link carries data

**What to build:** An object with the type `link@1`, a `from` and a `to` makes the input follow the output, or the event make the call.

**Blocked by:** 01

- [x] State to state, event to state and event to call work as the design says
- [x] Ports that do not match carry nothing, and `error` of the link says why
- [x] The link waits for objects that are not there yet, and says so
- [x] A new link gives the current value at once. After a restart, only one that has changed is given
- [x] Of several values that arrive together, only the last is given, and an event older than 10 seconds starts nothing
- [x] An event or an on-demand value is sent by its owner as long as a link needs it
- [x] An input follows one state only
- [x] The Explorer finds a link from both objects, and shows its two ends
