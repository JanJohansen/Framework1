# 08: Debug ports, read only

**What to build:** The panel shows the debug ports of an object, which can be read but not changed, in a section that is closed at first.

**Blocked by:** none

**Status:** done. The section and its read-only rule are tested in `explorer-debug.browser.ts`. Stopping the followings when it closes is by code, not yet tested directly.

**Design:** [Debug ports](../../../docs/architecture.md#debug-ports)

- [x] The section appears only when the object has debug ports
- [x] It is closed at first, and its values are followed only while it is open (closing stops the followings, by code)
- [x] No control changes a debug port
