# 07: The lamps as a plugin

**What to build:** The lamps leave the page and become a plugin with only UI. F1 compiles it on its own, and the page finds and loads it like any other plugin. Everything that the lamps do today still works.

**Blocked by:** 05, 06

**Status:** done

**Design:** [the lamps plugin](../spec.md#the-lamps-plugin), [compiling](../spec.md#compiling-the-ui-of-plugins), [loading](../spec.md#loading-it-in-the-page), [ADR 0003](../../../docs/adr/0003-plugins-extend-ui-with-vue-slots.md)

- [x] An installed plugin can have a plugin server, UI, or both. One without a plugin server has no process, and is not reported as failing
- [x] F1 compiles each plugin on its own at start, and only if the plugin, the SDK or the version of Vue has changed. Nothing is written in the folder of the plugin
- [x] Vue is left out of the plugin and comes from the page. There is one copy of Vue on the page
- [x] The output `ui` of `plugin@1` tells where the finished UI is, and the address changes when the content does. It is missing for a plugin without UI. Only F1 can set it
- [x] The page finds plugins with a query, and loads nothing before the browser is approved
- [x] The lamps plugin depends only on the framework SDK. Its functions moved with their tests
- [x] The browser test from ticket 05 passes with the lamps as a plugin
- [x] `bun run dev` still shows the lamps. Showing an edit at once comes in ticket 08
- [x] The size of what the page loads is measured before and after, and written here

## Comments

Built 2026-12-23. The page asks for `plugin@1`, loads the UI of each plugin once, and shows their views below each other until the [frame](11-the-frame.md) is built.

**Size of what the page loads**, in bytes:

| | Before | After |
| --- | --- | --- |
| Page: HTML, CSS and JavaScript | 101 075 | 32 046 |
| Vue | In the page | 117 114 |
| Lamps | In the page | 8 817 |
| **Total** | **101 075** | **157 977** |
| Total if compressed with gzip | 38 646 | 60 367 |

The increase is nearly all Vue. The page used to contain only the parts of Vue that it used, and now has all of it, because nobody knows what the plugins need. It is loaded once, and the browser keeps it. The server does not compress anything today.

Settled while building:

- **The finished UI is one JavaScript file that brings its own styles.** The page then has one address to load, both in daily use and with Vite.
- **The address contains a fingerprint of the source code**, not of the result. F1 can then see from the address alone whether there is something to compile. A changed comment also gives a new address.
- **`definePluginUi({ view })` is what the entry point of the UI exports.** The spec did not name it. `navigation`, `status` and `tool` are added with the frame.
- **A plugin that cannot be compiled does not stop F1.** The reason is in the console, and ticket 09 puts it in `error`.
- **The message about a lost connection moved from the lamps to the page**, since it is about all plugins.
- **`bun run dev` lets Vite compile the plugins too**, instead of serving finished ones. Vite stops showing edits in a program that has also built something.

To know in later tickets:

- `bun run dev` was tried in Edge with a made-up Home Assistant: the lamps are shown and can be switched, without warnings. This is not a part of the browser test. Whether an edit is shown at once was not tried, and is ticket 08.
- F1 looks for changes in the plugin, the framework SDK and the protocol. When a plugin uses the SDK of another plugin, that SDK must be looked at too.
- A UI that cannot be loaded is only reported in the console of the browser. Ticket 09 shows it.
