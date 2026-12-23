# 09: When the UI of a plugin fails

**What to build:** A plugin that cannot be compiled, loaded or drawn says so in its own place, and everything else on the page still works.

**Blocked by:** 07

**Status:** done

**Design:** [loading](../spec.md#loading-it-in-the-page), [compiling](../spec.md#compiling-the-ui-of-plugins), [the plugin's own object](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [x] A plugin that needs a function that the Vue of the page does not have gets an `error` that names it, and no `ui`. The same goes for one that cannot be compiled. Its plugin server still runs
- [x] F1 keeps its own texts in `error` apart from those of the plugin and shows both, so that neither overwrites the other. The rule in the protocol is updated
- [x] UI that cannot be loaded, or a component that throws, shows the name of the plugin and the error in its place. The rest of the page goes on
- [x] When the UI has changed while a page is open, the page keeps what it has and says that a reload gives the new version
- [x] The browser test has a plugin that fails

## Comments

Built 2026-12-23. The part `failing` of the browser test has three plugins that fail, each in its own way, next to the lamps and one that works.

| What fails | Where it is told |
| --- | --- |
| The UI cannot be compiled, or needs something that Vue does not have | `error` of the plugin and the console of F1, in one line such as `View.vue:2:6: Element is missing end tag.` |
| The finished UI cannot be loaded | In the place of the plugin on the page |
| A component throws an error | In the place of the plugin on the page |

Settled while building:

- **The hub puts the two kinds of text together.** It keeps those of F1, and adds what the plugin sends after them. When the process stops or starts again, the texts of the plugin are removed, as before.
- **What could be drawn stays on the page, below the error.** A click that fails is told in the same way, and does not take the rest of the view away.
- **A UI that did not work is loaded again when it has a new version**, without a reload, since there is nothing on the page to keep.
- **What F1 builds no longer depends on `NODE_ENV`.** The browser test found that a plugin was compiled as for development when the variable had another value, and that it then drew a component whose script had failed.

To know in later tickets:

- A plugin whose UI could not be compiled has no place on the page, since it has no `ui`. The page shows nothing about it until the admin plugin (16) lists `error`.
- Vue functions that are reached through `import * as Vue` are not checked.
- An error in a timer or in other code that Vue does not call is not noticed by the page.
- In the frame (11), `PluginPlace.vue` belongs around each thing that a plugin places there.
