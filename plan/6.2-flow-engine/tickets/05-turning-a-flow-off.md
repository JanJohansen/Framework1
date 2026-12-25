# 05: Turning a flow off

**What to build:** Each flow has a button in the list of flows that turns it off and on again, without deleting it.

**Blocked by:** None. The button moves to the tree with [6.3 ticket 05](../../6.3-flow-editor/tickets/05-a-tree-of-flows.md)

From the owner, 2026-12-25.

- [x] A button for each flow in the list, only for administrators
- [x] It can be seen in the list and in the editor that a flow is off, and that it is not the same as one that has stopped because of an error
- [x] A flow that is off does nothing, also not its links directly between two devices
- [x] It is still off after a restart of F1, and can be edited and deployed meanwhile without starting

**Proposed:** turning it on is like a restart of F1. Its nodes have the values that they had, and a link carries something only if its source has changed since.

**As built:** The word on the page is Disable, as for clients and plugins. A flow that has never been deployed has no such button, since it does nothing yet. The proposal was built as it is written.
