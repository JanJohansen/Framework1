# 03: Asking for history

**What to build:** Any program can read the history of a port, and follow it from there. An administrator can delete it.

**Blocked by:** 02

- [x] `get` with `history` works in the protocol and in the SDK, and does not hold up the messages of others
- [x] `subscribe` with `history` in the SDK gives earlier and new entries, without losing or repeating any, also when the connection has been lost
- [x] `f1/history` says how much space history takes and what is wrong, and has a call that deletes
- [x] The documents say how it is used

**As built:**

- In the protocol, only `get` has `history`. The design had it on `subscribe` too, but a client has to put earlier and live entries together in any case.
- The problem of a full disk is shown on `f1/history` within a minute.
