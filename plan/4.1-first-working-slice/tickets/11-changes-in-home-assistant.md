# 11: Changes in Home Assistant

**What to build:** Devices become objects, and F1 follows what happens in Home Assistant without being restarted: new names and rooms, a restart, and a lost connection.

**Blocked by:** 09, 10

**Design:** [devices](../../../docs/design/home-assistant.md#devices-are-the-objects), [when something is missing](../../../docs/design/home-assistant.md#when-something-is-missing), [connecting](../../../docs/design/home-assistant.md#connecting)

- [x] Each device that is not disabled is an object, and its entities have the tag `device-id`. A child device has the ID of its parent there
- [x] Device objects and the tag `device-id` come from one module that nothing else depends on. Without it, only the tests of that module fail
- [x] When entities, devices or areas change, the plugin reads the three lists again, at most once a second, and sends only what is different
- [x] An entity that gets a new ID becomes a new object, and the old one is removed
- [x] When Home Assistant restarts, objects stay. Those that are missing are removed only when it says that it has finished starting
- [x] Without a connection to Home Assistant, every object keeps its last value and says so in `error`. The plugin's own object says why, without revealing the token
- [x] The plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute, and the errors disappear when it succeeds

## Comments

Built 2026-12-23. The tests are `changes`, `devices`, `connecting` and `program` in `plugins/home-assistant/test`.

It was run against the real installation, reading only: 815 entities and 145 enabled devices became 960 objects in 0.15 seconds, and none was refused. A restart of the real Home Assistant has not been tried, only one of the made-up one.

The devices were removed as an experiment: `devices.ts`, its type and the lines in `plugin-server.ts` that use it. Only the tests in `devices.test.ts` failed.

Settled while building, and recorded in the design document:

- The plugin keeps running when Home Assistant is gone or a setting is missing or wrong, and says so on its own object.
- Wrong settings are not tried again, because Home Assistant can shut out who fails to log in.
- The plugin sends pings, so that it also notices a connection that is lost without a word.
- Until Home Assistant has finished starting, what has not appeared yet says that there is no contact with it.
