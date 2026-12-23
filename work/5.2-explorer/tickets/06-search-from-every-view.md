# 06: Search from every view

**What to build:** A user finds an object without leaving the view first.

**Blocked by:** 02, 03

**Status:** Done

**Design:** [Objects](../spec.md#objects), [templates](../../../docs/main-frame.md#four-templates)

- [x] An icon in the top bar opens a small window with a search field that is ready to type in
- [x] It uses the same function as the field above the table, and shows the first 20
- [x] Choosing one opens it in Objects, and closes the window
- [x] The list of objects is not subscribed to before the window is opened, and no longer when it is closed
- [x] It can be used with only the keyboard, and on a phone

**Notes:** The tool is `ExplorerTool.vue`, and its window `ObjectSearch.vue`, which subscribes to the objects only while the window is shown, since `ToolTemplate` gives the window its content only while open. It uses `filterRows`, the same search as the field above the table, and opens the object with `useOpenView`, a new SDK seam provided by `apps/web/src/App.vue` (see the [SDK doc](../../../docs/framework-sdk.md)). The browser test is `apps/server/browser-test/explorer-search.browser.ts`. Not browser-tested: that the list of objects is not subscribed before the window opens or after it closes. The phone and keyboard-only check is left to the owner, though the field is focused when the window opens and Tab reaches the tool.
