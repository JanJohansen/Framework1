# 09: The log

**What to build:** everything that agents do is [saved](../../../docs/design/orchestrator.md#the-log) and can be read again.

**Blocked by:** 06

- [ ] The framework gives each plugin a folder for its own files, and the guide for plugin developers says so
- [ ] Entries are saved by agent, task and time, and are read some at a time
- [ ] Nothing is missing after the orchestrator has been restarted while an agent worked
- [ ] Entries older than the setting are removed
- [ ] No key or other secret of F1 is in it
