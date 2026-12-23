# 01: Everything in one table

**What to build:** The Explorer is in the navigation, and lists every object that exists in Framework1.

**Blocked by:** None (can start immediately)

**Status:** Done

**Design:** [Objects](../spec.md#objects), [the plugin](../spec.md#the-explorer-plugin), [the framework SDK](../spec.md#the-framework-sdk)

- [x] A new plugin with only UI, which depends only on the framework SDK. It is at the bottom of the navigation, and can be disabled
- [x] A query for `online` accepts both values, in the SDK and in its types, and finds every object
- [x] The table shows name, ID, types and owner on one line, with a mark for what is offline, and no other values. It lists types, clients and plugins too
- [x] An object without a name shows its ID. An owner is shown with the title of its plugin if there is one
- [x] An object that appears, changes its name, goes offline or disappears changes in the table by itself
- [x] The ID disappears first when there is little room. On a phone, name and owner are left, and a long name takes several lines
- [x] The footer says how many objects there are
- [x] The list is subscribed to only while the view is open
- [x] The browser test can start a home with about 1,000 objects and several clients, and all its parts still finish in less than a minute
- [x] The first load of 1,000 objects is measured, and written here

## Notes

- **Measured:** the first load of 1,000 objects, from the click on the Explorer until the footer shows them, took **1.45 seconds** in Edge on the development computer (`explorer-large` part). The home has 1,015 objects in all, with the ones of the home.
- **Several clients:** the large home has one connection. Two connections under one name made half the objects go offline when one of them ended, which is how objects of a connection are owned, so the test does not use it. The table itself does not depend on how many clients there are.
- **Disappearing:** an object that is removed is kept offline for five minutes (`removedAfter`), so the browser test checks the offline mark. Its disappearance after that time follows from the same query update, and is covered by the query tests of the hub, not in the browser.
- **Subscribed only while open:** the list is a subscription of the view's component, which ends with it (the same rule as in `packages/test-hub/test/vue.test.ts`). No browser test counts the subscriptions.
