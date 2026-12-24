# 10: Everything in Home Assistant

**What to build:** Every entity with a state becomes an object, and not only the lamps. Sensors have real numbers with units, and choices, dates and two-state values have the right value type.

**Blocked by:** 02, 05

**Design:** [types](../../../docs/design/home-assistant.md#value-types-of-entities), [everything else](../../../docs/design/home-assistant.md#value-types-of-entities), [when something is missing](../../../docs/design/home-assistant.md#when-something-is-missing)

- [x] Entities that can be switched have `switchable@1`. All others have the output `state`, described in the object's own `definition`
- [x] The value type follows the table in the design, with a test for each row
- [x] Values with two states are always `true` and `false`, never the texts `on` and `off`
- [x] A value that does not fit its value type gives no value, and `error` says what was received
- [x] All tags in the design are set, except `device-id`, which comes in ticket 11
- [x] `attributes` is an on-demand `json@1` with everything Home Assistant says about the entity
- [x] Attributes whose name says that they are secret are left out, and so are addresses that contain a token. A test shows it for a camera and an image
- [x] An entity that is not in the registry of Home Assistant becomes an object too
- [x] The plugin has been run against the real installation. Only counts are written down, and no names or values

## Comments

Built 2026-12-23. The tests are `entities` and `lamps` in `plugins/home-assistant/test`.

It was run against the real installation, reading only. All 815 entities became objects in 0.2 seconds, and none was refused:

| | |
| --- | --- |
| `number@1` | 269 |
| `boolean@1` | 175 |
| `date-time@1` | 140 |
| `switchable@1` | 105 |
| `enum@1` | 69 |
| `string@1` | 55 |
| `time@1` | 2 |
| With a value | 526, and all of them fit their value type |
| No contact | 214 |
| Not registered | 3 |

Neither the token of the plugin, an `access_token` nor an address with a token could be read in any object.

13 choices were `on` or `off` in that installation. They are a `select`, so they are texts from its list of choices.

To know in later tickets:

- **11:** the tags that come from the registry are given to `announceEntity` once. They must be able to change.
- When the unit or the choices of an entity change, the object is announced again as a whole, because a patch cannot replace a definition.
