# 07: The lamps as a plugin

**What to build:** The lamps leave the page and become a plugin with only UI. F1 compiles it on its own, and the page finds and loads it like any other plugin. Everything that the lamps do today still works.

**Blocked by:** 05, 06

**Status:** ready-for-agent

**Design:** [the lamps plugin](../spec.md#the-lamps-plugin), [compiling](../spec.md#compiling-the-ui-of-plugins), [loading](../spec.md#loading-it-in-the-page), [ADR 0003](../../../docs/adr/0003-plugins-extend-ui-with-vue-slots.md)

- [ ] An installed plugin can have a plugin server, UI, or both. One without a plugin server has no process, and is not reported as failing
- [ ] F1 compiles each plugin on its own at start, and only if the plugin, the SDK or the version of Vue has changed. Nothing is written in the folder of the plugin
- [ ] Vue is left out of the plugin and comes from the page. There is one copy of Vue on the page
- [ ] The output `ui` of `plugin@1` tells where the finished UI is, and the address changes when the content does. It is missing for a plugin without UI. Only F1 can set it
- [ ] The page finds plugins with a query, and loads nothing before the browser is approved
- [ ] The lamps plugin depends only on the framework SDK. Its functions moved with their tests
- [ ] The browser test from ticket 05 passes with the lamps as a plugin
- [ ] `bun run dev` still shows the lamps. Showing an edit at once comes in ticket 08
- [ ] The size of what the page loads is measured before and after, and written here
