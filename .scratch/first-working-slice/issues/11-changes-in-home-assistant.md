# 11: Changes in Home Assistant

**What to build:** Devices become objects, and F1 follows what happens in Home Assistant without being restarted: new names and rooms, a restart, and a lost connection.

**Blocked by:** 09, 10

**Status:** ready-for-agent

**Design:** [devices](../../../docs/home-assistant.md#devices), [when something is missing](../../../docs/home-assistant.md#when-something-is-missing), [connecting](../../../docs/home-assistant.md#connecting)

- [ ] Each device that is not disabled is an object, and its entities have the tag `device-id`. A child device has the ID of its parent there
- [ ] Device objects and the tag `device-id` come from one module that nothing else depends on. Without it, only the tests of that module fail
- [ ] When entities, devices or areas change, the plugin reads the three lists again, at most once a second, and sends only what is different
- [ ] An entity that gets a new ID becomes a new object, and the old one is removed
- [ ] When Home Assistant restarts, objects stay. Those that are missing are removed only when it says that it has finished starting
- [ ] Without a connection to Home Assistant, every object keeps its last value and says so in `error`. The plugin's own object says why, without revealing the token
- [ ] The plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute, and the errors disappear when it succeeds
