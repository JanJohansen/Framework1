# 07: The API of scripts is that of F1

Feedback from the owner, 2026-12-28.

**What to build:** a script uses the same calls as every other client of F1, as in the proposed [design](../../../docs/design/script-api.md).

**Blocked by:** The owner approves the design

- [ ] It is called "subscribe" and not "follow", in the API, on the page and in the debug output of the node
- [ ] The API is close to the generic one of F1, which leads to the Core DB
- [ ] `notifications.show` and `notifications.end` stay as they are
- [ ] All that a script can use is documented in one place, which the document about script types leads to
- [ ] The example with low batteries uses it
