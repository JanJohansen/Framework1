# 07: The API of scripts is that of F1

Feedback from the owner, 2026-12-28.

**What to build:** a script reads with the same calls as every other client of F1, as in the [design](../../../docs/design/script-api.md#reading).

**Blocked by:** [09](09-the-changes-of-a-query-are-a-patch.md)

- [ ] A script has `f1.get`, `f1.subscribe` and `f1.describe`, which are the same as in the SDK
- [ ] `objects` is removed
- [ ] It is called "subscribe" and not "follow", in the API, on the page and in the debug output of the node
- [ ] `notifications.show` and `notifications.end` stay as they are
- [ ] `f1.patch`, `f1.call` and `f1.announce` are an error that says that scripts cannot modify objects yet
- [ ] All that a script can use is documented in one place, which the document about script types leads to
- [ ] The editor, the help, the guide for agents and the example with low batteries use it
