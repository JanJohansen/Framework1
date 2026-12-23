# 10: Disabling a plugin

**What to build:** An administrator stops a plugin that causes trouble while everything else runs, and starts it again later.

**Blocked by:** 03, 07

**Status:** done

**Design:** [disabling a plugin](../../../docs/architecture.md#disabling-a-plugin), [the spec](../spec.md#plugins)

- [x] `setDisabled` on `plugin@1` stops the process and does not start it again. A restart that was waiting is cancelled. Enabling starts it at once
- [x] It stays disabled after a restart of F1
- [x] Its UI disappears from every open page at once, and returns when it is enabled
- [x] Only an administrator that is not disabled may do it
- [x] A plugin that the list of installed plugins marks as needed cannot be disabled, and the refusal says why. The hub knows no names
- [x] A plugin without a plugin server can be disabled too
- [x] A plugin cannot set `disabled` or `ui` on its own object

## Comments

Built 2026-12-23. Until the admin plugin (16) is built, a plugin can be disabled only by a program that makes the call.

Settled while building:

- **A needed plugin has `neededFor` in the list of installed plugins**, with the end of the sentence that explains it: "it is needed to approve new devices". Its object does not have the call `setDisabled`, so the admin plugin can see that the switch cannot be used. Whoever calls it anyway gets `conflict` with the reason.
- **A plugin that was disabled before it became needed runs again.**
- **The process is killed, not asked to stop**, because a plugin that causes trouble may not react. When F1 itself stops, the plugins are asked, as before.
- **A plugin that is enabled while its process is still ending** is started as soon as it has ended, so there are never two.
- **Enabling is a new beginning.** A plugin that had crashed many times does not have to wait for its next restart.

To know in later tickets:

- The styles of a plugin stay on an open page after it has been disabled. They apply to nothing once they are limited to the places of the plugin (12).
- The object of a plugin that has been taken out of the list of installed plugins stays in the saved data, as before. It cannot be disabled or enabled. It should be removed when plugins can be uninstalled.
