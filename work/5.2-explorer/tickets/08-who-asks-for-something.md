# 08: Who asks for something

**What to build:** The panel of an object also says who has set its inputs or made its calls, a moment ago or earlier.

**Blocked by:** 07

**Status:** Done

**Design:** [What F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [x] `client@1` has the on-demand output `_requests`: the address of each input and call that the client has used, and when it last did. The values are not there
- [x] Requests are noted all the time, also while nobody looks
- [x] A request that F1 accepts is noted, also if the owner then fails. One that F1 refuses is not
- [x] F1 keeps the 1,000 addresses that a client has used most recently, and forgets them when its last connection ends
- [x] It changes at most once a second, and no client or plugin can change it
- [x] "Used by" also lists those that have asked the object for something, with the input or call and the time

**Notes:** The requests are kept by `packages/core/src/request-log.ts` (the latest 1,000 addresses of each client, forgotten when its last connection ends). The hub notes them in `passOn` and `call` in `hub.ts`, only after F1 has accepted them. `_requests` is computed in `own-on-demand.ts` with `_subscriptions`, so it is at most one second old, also for a subscriber who comes between two checks. Tests: `packages/test-hub/test/who-asks.test.ts`. "Used by" lists the requests in `UsedBy.vue`, with the pure function in `used-by.ts`. The browser test is `apps/server/browser-test/explorer-used-by.browser.ts`.
