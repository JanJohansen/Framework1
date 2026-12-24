# 03: Asking for history

**What to build:** Any program can read the history of a port, and follow it from there. An administrator can delete it.

**Blocked by:** 02

- [ ] `get` with `history` works in the protocol and in the SDK, and does not hold up the messages of others
- [ ] `subscribe` with `history` in the SDK gives earlier and new entries, without losing or repeating any, also when the connection has been lost
- [ ] `f1/history` says how much space history takes and what is wrong, and has a call that deletes
- [ ] The documents say how it is used
