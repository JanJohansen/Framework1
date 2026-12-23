# 10: Everything in Home Assistant

**What to build:** Every entity with a state becomes an object, and not only the lamps. Sensors have real numbers with units, and choices, dates and two-state values have the right value type.

**Blocked by:** 02, 05

**Status:** ready-for-agent

**Design:** [types](../../../docs/home-assistant.md#types), [everything else](../../../docs/home-assistant.md#everything-else), [when something is missing](../../../docs/home-assistant.md#when-something-is-missing)

- [ ] Entities that can be switched have `switchable@1`. All others have the output `state`, described in the object's own `definition`
- [ ] The value type follows the table in the design, with a test for each row
- [ ] Values with two states are always `true` and `false`, never the texts `on` and `off`
- [ ] A value that does not fit its value type gives no value, and `error` says what was received
- [ ] All tags in the design are set, except `device-id`, which comes in ticket 11
- [ ] `attributes` is an on-demand `json@1` with everything Home Assistant says about the entity
- [ ] Attributes whose name says that they are secret are left out, and so are addresses that contain a token. A test shows it for a camera and an image
- [ ] An entity that is not in the registry of Home Assistant becomes an object too
- [ ] The plugin has been run against the real installation. Only counts are written down, and no names or values
