# 09: Faulty plugins

**What to build:** A plugin that crashes or hangs is restarted by itself. In the meantime, the page shows that the values may be outdated, and the plugin's object says what is wrong.

**Blocked by:** 06, 08

**Status:** done

**Design:** [when a client fails](../../../docs/protocol.md#when-a-client-fails), [the plugin's own object](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [x] A plugin that crashes is restarted at once, then after 1, 2 and 4 seconds and so on, up to once a minute
- [x] A plugin that hangs is stopped first and then restarted
- [x] While the plugin is not running, F1 writes the reason in the `error` output of its object. It is empty again when the plugin works
- [x] A connected plugin can set the outputs of its own plugin object through `f1.plugin`, and of no other plugin's object
- [x] The page shows lamps that are offline with their last values, marked as possibly outdated
- [x] The page says when it has lost its own connection to F1, and recovers without being reloaded
- [x] The tests use small test plugins that crash and hang on purpose

## Comments

Built 2026-12-23. The tests are `faulty-plugins` in `apps/server/test` and `own-plugin` in `packages/test-hub/test`.

The page was tried in Edge with a made-up Home Assistant. F1 was killed and started again while the page was open, and Home Assistant was stopped.

Settled while building, and recorded in the design documents:

- A plugin that has been connected for a minute is restarted at once again the next time it fails.
- A process that has been without a connection for 30 seconds also counts as hanging. That covers a plugin that hangs before it has connected.
- The plugin can change nothing on its own object except the outputs.

To know in later tickets:

- **11:** the Home Assistant plugin still ends when it loses Home Assistant, and F1 restarts it. Its object then only says that it has stopped, and with which exit code.
- **11:** `startTestHub({ plugins: ["home-assistant"] })` makes the plugin's object, so that a test can read what the plugin says there.
- A page can still look connected for a long time if the network disappears without a word, as described in ticket 08.
