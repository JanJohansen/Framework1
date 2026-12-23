# 09: Faulty plugins

**What to build:** A plugin that crashes or hangs is restarted by itself. In the meantime, the page shows that the values may be outdated, and the plugin's object says what is wrong.

**Blocked by:** 06, 08

**Status:** ready-for-agent

**Design:** [when a client fails](../../../docs/protocol.md#when-a-client-fails), [the plugin's own object](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [ ] A plugin that crashes is restarted at once, then after 1, 2 and 4 seconds and so on, up to once a minute
- [ ] A plugin that hangs is stopped first and then restarted
- [ ] While the plugin is not running, F1 writes the reason in the `error` output of its object. It is empty again when the plugin works
- [ ] A connected plugin can set the outputs of its own plugin object through `f1.plugin`, and of no other plugin's object
- [ ] The page shows lamps that are offline with their last values, marked as possibly outdated
- [ ] The page says when it has lost its own connection to F1, and recovers without being reloaded
- [ ] The tests use small test plugins that crash and hang on purpose
