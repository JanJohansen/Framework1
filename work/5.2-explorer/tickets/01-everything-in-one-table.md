# 01: Everything in one table

**What to build:** The Explorer is in the navigation, and lists every object that exists in Framework1.

**Blocked by:** None (can start immediately)

**Status:** not started

**Design:** [Objects](../spec.md#objects), [the plugin](../spec.md#the-explorer-plugin), [the framework SDK](../spec.md#the-framework-sdk)

- [ ] A new plugin with only UI, which depends only on the framework SDK. It is at the bottom of the navigation, and can be disabled
- [ ] A query for `online` accepts both values, in the SDK and in its types, and finds every object
- [ ] The table shows name, ID, types and owner on one line, with a mark for what is offline, and no other values. It lists types, clients and plugins too
- [ ] An object without a name shows its ID. An owner is shown with the title of its plugin if there is one
- [ ] An object that appears, changes its name, goes offline or disappears changes in the table by itself
- [ ] The ID disappears first when there is little room. On a phone, name and owner are left, and a long name takes several lines
- [ ] The footer says how many objects there are
- [ ] The list is subscribed to only while the view is open
- [ ] The browser test can start a home with about 1,000 objects and several clients, and all its parts still finish in less than a minute
- [ ] The first load of 1,000 objects is measured, and written here
