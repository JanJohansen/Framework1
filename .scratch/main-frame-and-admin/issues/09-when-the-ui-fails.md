# 09: When the UI of a plugin fails

**What to build:** A plugin that cannot be compiled, loaded or drawn says so in its own place, and everything else on the page still works.

**Blocked by:** 07

**Status:** ready-for-agent

**Design:** [loading](../spec.md#loading-it-in-the-page), [compiling](../spec.md#compiling-the-ui-of-plugins), [the plugin's own object](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [ ] A plugin that needs a function that the Vue of the page does not have gets an `error` that names it, and no `ui`. The same goes for one that cannot be compiled. Its plugin server still runs
- [ ] F1 keeps its own texts in `error` apart from those of the plugin and shows both, so that neither overwrites the other. The rule in the protocol is updated
- [ ] UI that cannot be loaded, or a component that throws, shows the name of the plugin and the error in its place. The rest of the page goes on
- [ ] When the UI has changed while a page is open, the page keeps what it has and says that a reload gives the new version
- [ ] The browser test has a plugin that fails
