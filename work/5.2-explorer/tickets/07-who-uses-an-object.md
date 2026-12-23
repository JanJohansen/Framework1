# 07: Who uses an object

**What to build:** The panel of an object says which clients use it, and which parts of it.

**Blocked by:** 04

**Status:** Done

**Design:** [What F1 tells about its clients](../spec.md#what-f1-tells-about-its-clients), [who uses what](../spec.md#who-uses-what), [protocol](../../../docs/protocol.md#what-f1-tells-about-a-client)

- [x] `client@1` has the on-demand output `_subscriptions`, a list of the addresses that the client subscribes to, queries included
- [x] The hub answers for on-demand outputs on its own objects, by the same rules as any other owner. Nothing is saved
- [x] It changes at most once a second, and only when there is something new
- [x] All connections of a client count together. A client that is not connected has none
- [x] No client or plugin can change it
- [x] "Used by" lists the clients that subscribe to the selected object, with the ports. This browser is marked "This browser"
- [x] A query does not count as using what it finds
- [x] Who uses what is found by plain functions with tests of their own

**Notes:** The hub computes `_subscriptions` in `packages/core/src/own-on-demand.ts`, which keeps the value only while somebody subscribes and checks it once a second. `addressesOfClient` in `hub.ts` collects the addresses of all connections of a client, using `addressesOf` in `subscriptions.ts`. The value is never given to the Core DB, so nothing is saved. Tests are in `packages/test-hub/test/who-subscribes.test.ts`. The function that works out who uses an object is `plugins/explorer/src/ui/used-by.ts` (tests in `plugins/explorer/test/used-by.test.ts`), shown by `UsedBy.vue` in the panel. The browser test is `apps/server/browser-test/explorer-used-by.browser.ts`. Two limits: a query names its own address, so a query does not count as use. But a query with parts (`outputs.on`) makes the subscriptions to those parts, and they look like direct ones, so the list counts them. The Explorer's own query has no parts, so this does not matter yet. `_traffic` and `_requests` belong to tickets 08 and 09.
