# 10: Disabling a plugin

**What to build:** An administrator stops a plugin that causes trouble while everything else runs, and starts it again later.

**Blocked by:** 03, 07

**Status:** ready-for-agent

**Design:** [disabling a plugin](../../../docs/architecture.md#disabling-a-plugin), [the spec](../spec.md#plugins)

- [ ] `setDisabled` on `plugin@1` stops the process and does not start it again. A restart that was waiting is cancelled. Enabling starts it at once
- [ ] It stays disabled after a restart of F1
- [ ] Its UI disappears from every open page at once, and returns when it is enabled
- [ ] Only an administrator that is not disabled may do it
- [ ] A plugin that the list of installed plugins marks as needed cannot be disabled, and the refusal says why. The hub knows no names
- [ ] A plugin without a plugin server can be disabled too
- [ ] A plugin cannot set `disabled` or `ui` on its own object
