# 09: The changes of a query are a patch

Feedback from the owner, 2026-12-28.

**What to build:** `onChange` of a query gives only what has changed, as in the [design](../../../docs/design/framework-sdk.md#onchange-of-a-query-gives-a-patch).

**Blocked by:** Nothing

- [x] A changed object is in the patch with only what is different, a new one with all of it, and one that is gone as `null`
- [x] `data` has all matches, and is updated before the listeners are called
- [x] The SDK has a function that applies the patch to the objects that somebody already has, which also works on reactive data in Vue
- [x] `onChange` is only called when the value has changed. For a single address it gives the new value
- [x] It is written down whether the function that is given is a callback or an event handler
- [x] `data` in Vue is still complete and reactive
- [x] The plugins that listen to a query use the patch, or `data`
- [x] The design of the SDK and the guide for plugin developers describe it
