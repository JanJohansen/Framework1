# Home Assistant plugin design

Status: proposal, 2026-12-23. Not yet agreed, and nothing here is implemented.

The Home Assistant plugin shows everything in a Home Assistant installation as live objects. It only reads at first. The facts are in the [research](research/home-assistant.md). "Entity", "device" and "area" are Home Assistant's own words here.

## From entity to object

**Every entity with a state becomes one object.** A device or an area is not an object of its own for now, but can be found through tags.

```ts
{
  id: "home-assistant/light.reading_lamp",
  type: ["home-assistant.light@1", "home-assistant.dimmable-light@1", "home-assistant.entity@1"],
  name: "Reading lamp",
  tags: {
    room: ["Living room"], device: ["Reading lamp"], integration: ["hue"], domain: ["light"],
  },
  outputs: {
    on: { value: true, ts: 1798034700120 },
    brightness: { value: 50.2, ts: 1798034702500 },
    attributes: { onDemand: true },
    error: { value: [] },
  },
}
```

- **The ID is the entity ID**, because the user knows it and can read it. If it is changed in Home Assistant, the object gets a new ID, and what a user has set on the old one must be moved by hand. Home Assistant's internal ID would survive the change, but nobody can read it, and not every entity has one.
- **`ts` is when Home Assistant saw the change.** For the state it is the time when it last changed.
- **Not persistent**, since the plugin announces the objects again.

| Tag | From |
| --- | --- |
| `room` | The name of the entity's area, or of its device's area. Called `room` so that other plugins can use the same tag |
| `device` | The name of the device |
| `integration` | The part of Home Assistant that provides it, such as `hue` |
| `domain` | The part of the entity ID before the dot |
| `device-class` | What is measured, such as `temperature` |
| `category` | `diagnostic` or `config`, for entities that are not in daily use |

## Types

A lamp that can only be switched has no brightness. Each ability is therefore a type of its own, and a lamp has the ones that fit:

| Type | Outputs | Given to |
| --- | --- | --- |
| `home-assistant.entity@1` | `attributes`: `json@1`, on demand | Every entity |
| `home-assistant.light@1` | `on`: `boolean@1` | Every light |
| `home-assistant.dimmable-light@1` | `brightness`: `number@1`, 0 to 100 % | Lights with any mode except `onoff` |
| `home-assistant.color-temperature-light@1` | `colorTemperature`: `number@1`, K | Lights with `color_temp` |
| `home-assistant.color-light@1` | `color`: `record@1` with hue and saturation | Lights with a colour mode |

- **`attributes` has everything Home Assistant says about the entity**, so nothing is hidden because the plugin does not know it. It is on demand, since it can change often and is seldom looked at.
- **Shared types such as `lamp@1` wait** until a second plugin has lamps ([question 14](architecture.md#open-questions)). Adding one to the list later breaks nothing.
- **Inputs come later** in the same types, when switching is added.

### Everything else

All other entities have `home-assistant.entity@1` and one output of their own, `state`. Its value type is found with these rules:

| Entity | Value type |
| --- | --- |
| Domains that are on or off, such as `binary_sensor` and `switch` | `boolean@1` |
| `number`, `input_number`, `counter`, and sensors with a unit or a numeric class | `number@1` with the unit |
| `select`, `input_select`, and sensors with a list of choices | `enum@1` with the choices |
| `button`, `scene`, `event`, and sensors with a point in time | `date-time@1` |
| Sensors with a date | `date@1` |
| The rest | `string@1` |

A domain gets a type of its own when there is something to gain from it, such as a doorbell with a real event output.

The unit is different for each sensor, so a type cannot describe the output. The object does it itself, in the same form as a type:

```ts
{
  id: "home-assistant/sensor.outside",
  type: ["home-assistant.entity@1"],
  definition: { outputs: { state: { portType: "state", valueType: { type: "number@1", unit: "°C" } } } },
  outputs: { state: { value: 21.5, ts: 1798034700000 } },
}
```

This needs an addition to the Core DB design: `definition` is a part of every object, changed by the owner. The design says that an object may add its own ports, but not where they are described.

## When something is missing

| Situation | What the object shows |
| --- | --- |
| `unknown` | The output has no value. The patch is `{ value: null }`, which removes it |
| `unavailable` | The last value stays, as for an offline object, and `error` says "Home Assistant has no contact with it" |
| No connection to Home Assistant | The same on every object: "No connection to Home Assistant". The plugin's own object says why |
| The value does not fit its value type | The output has no value, and `error` says what was received |
| The entity is removed | The object is removed |
| Entities are missing after Home Assistant has restarted | They are removed when it says that it has finished starting, not before |

**The plugin's own object** is `plugin/home-assistant`, which F1 owns. The plugin must still be able to say "No answer from 10.0.0.5" there. Proposed rule: a plugin that is connected may set the outputs of its own plugin object, and F1 sets `error` only while the plugin is not running. They never write at the same time.

## Connecting

- The address and the token are configuration of the plugin's object. The token is marked `secret`. Until the Explorer exists, they come from `HOME_ASSISTANT_ADDRESS` and `HOME_ASSISTANT_TOKEN` in `.env`.
- **A user of its own in Home Assistant**, without administrator rights, is recommended. The plugin can then be shut out without affecting anything else.
- **Only reading is guaranteed by the plugin**, because Home Assistant cannot limit a token. The code that sends commands has a fixed list of read commands. Switching will add to it, and only when the setting on the plugin's object is on.
- When the connection is lost, the plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute.
- When entities, devices or areas change in Home Assistant, the plugin reads the three lists again, at most once a second, and sends only what is different.

## Tests

The plugin's tests start a small fake Home Assistant with made-up entities, and a [test hub](framework-sdk.md#test-hub). Nothing from a real installation is saved in the repo.
