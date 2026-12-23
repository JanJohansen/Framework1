# 07: Who uses an object

**What to build:** The panel of an object says which clients use it, and which parts of it.

**Blocked by:** 04

**Status:** not started

**Design:** [What F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients), [who uses what](../spec.md#who-uses-what), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [ ] `client@1` has the on-demand output `_subscriptions`, a list of the addresses that the client subscribes to, queries included
- [ ] The hub answers for on-demand outputs on its own objects, by the same rules as any other owner. Nothing is saved
- [ ] It changes at most once a second, and only when there is something new
- [ ] All connections of a client count together. A client that is not connected has none
- [ ] No client or plugin can change it
- [ ] "Used by" lists the clients that subscribe to the selected object, with the ports. This browser is marked "This browser"
- [ ] A query does not count as using what it finds
- [ ] Who uses what is found by plain functions with tests of their own
