# 08: Who asks for something

**What to build:** The panel of an object also says who has set its inputs or made its calls, a moment ago or earlier.

**Blocked by:** 07

**Status:** not started

**Design:** [What F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [ ] `client@1` has the on-demand output `_requests`: the address of each input and call that the client has used, and when it last did. The values are not there
- [ ] Requests are noted all the time, also while nobody looks
- [ ] A request that F1 accepts is noted, also if the owner then fails. One that F1 refuses is not
- [ ] F1 keeps the 1,000 addresses that a client has used most recently, and forgets them when its last connection ends
- [ ] It changes at most once a second, and no client or plugin can change it
- [ ] "Used by" also lists those that have asked the object for something, with the input or call and the time
