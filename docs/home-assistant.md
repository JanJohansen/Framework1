# Home Assistant plugin design

Status: approved by the project owner, 2026-12-23, and [tried on a real installation](research/home-assistant.md#trial). It is implemented in the [first working slice](../.scratch/first-working-slice/spec.md), which only reads. [Switching lamps](#switching-lamps) is [built](../.scratch/switching-lamps/spec.md) too, but not yet tried on a real installation.

The Home Assistant plugin shows everything in a Home Assistant installation as live objects. It reads everything, and can switch lamps. The facts are in the [research](research/home-assistant.md). "Entity", "device" and "area" are Home Assistant's own words here.

## From entity to object

**Every entity with a state becomes one object, and so does every [device](#devices).** An area is only a tag.

```ts
{
  id: "home-assistant/light.reading_lamp",
  type: ["dimmable-light@1", "light@1", "switchable@1", "home-assistant.entity@1"],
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
- **`name` is the name in Home Assistant**, and is [shown instead of the ID](architecture.md#base-types).
- **`ts` is when Home Assistant saw the change.** For the state it is the time when it last changed. A value that goes away also gets the time from Home Assistant, so that the next value is not taken for an older one if the two clocks differ. Only `error` has the time when F1 heard of it. What solves an error can be older than the error itself, and must still replace it, also after the plugin has been restarted.
- **Only what is different is sent.** An output keeps its `ts` when something else on the entity has changed.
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

A lamp that can only be switched has no brightness. Each ability is therefore a type of its own, and a lamp has all the ones that fit. They are [shared types](architecture.md#shared-types), so that lamps from other plugins can use them too:

| Type | Given to |
| --- | --- |
| `switchable@1` | Every light, and other entities that can be turned on and off: `switch`, `input_boolean`, `fan`, `automation`, `script`, `siren`, `humidifier` and `remote` |
| `light@1` | Every light |
| `dimmable-light@1` | Lights with any mode except `onoff` |
| `color-temperature-light@1` | Lights with `color_temp` |
| `color-light@1` | Lights with a colour mode |

The plugin has two types of its own: `home-assistant.device@1` for [devices](#devices), and `home-assistant.entity@1` for every entity. The latter has the output `attributes`, which is a `json@1` and on demand.

- **`attributes` has everything Home Assistant says about the entity**, so nothing is hidden because the plugin does not know it. It is on demand, since it can change often and is seldom looked at.
- **Secrets are removed from `attributes`.** Cameras and images have an access token there, and in the address of their picture, and everyone connected to F1 could otherwise read it. The plugin leaves out attributes whose name says that they are secret, and addresses that contain a token or a password, also inside lists and nested attributes.
- **An attribute without a value is left out**, since nothing in F1 can have the value `null`.
- **Brightness is converted** from Home Assistant's 0 to 255 into 0 to 100 %, with one decimal.
- **Colour is RGB.** Home Assistant gives it for every lamp with a colour that is on, whichever mode the lamp uses.

### Everything else

Entities that are neither lights nor switchable have `home-assistant.entity@1` and one output of their own, `state`. Its value type is found with these rules:

| Entity | Value type |
| --- | --- |
| `binary_sensor`, `schedule` and `calendar`, which have two states and cannot be switched. A `group` too, while its state is `on` or `off` | `boolean@1` |
| `update` | `boolean@1`, `true` when an update is available |
| `number`, `input_number`, `counter`, and sensors with a unit or a numeric class | `number@1` with the unit |
| `select`, `input_select`, and sensors with a list of choices | `enum@1` with the choices. `string@1` if Home Assistant does not say what they are |
| `button`, `scene`, `event`, `datetime`, and sensors with a point in time | `date-time@1` |
| `image`, `notify`, `tts`, `stt`, `conversation` and `ai_task`, which show when they were last used or updated | `date-time@1` |
| `date`, and sensors with a date | `date@1` |
| `time` | `time@1` |
| The rest | `string@1` |

Home Assistant sends the texts `on` and `off` for a value with two states. The plugin always turns them into `true` and `false`, also for `switchable@1`. They stay texts only where they are two of several possibilities, such as a media player that is off, on, idle or playing.

A date and time is accepted only with a time zone, since it could otherwise mean different moments.

A domain gets a type of its own when there is something to gain from it, such as a doorbell with a real event output.

Normally, a type describes the ports, and the object only names the type. Here the unit is different for each sensor, so one type cannot describe the output of all of them. The object therefore describes it itself, in its [`definition`](architecture.md#definitions-on-objects):

```ts
{
  id: "home-assistant/sensor.outside",
  type: ["home-assistant.entity@1"],
  definition: { outputs: { state: { portType: "state", valueType: { type: "number@1", unit: "°C" } } } },
  outputs: { state: { value: 21.5, ts: 1798034700000 } },
}
```

## Devices

Every device that is not disabled is an object too:

```ts
{
  id: "home-assistant/device/4f1c...",
  type: ["home-assistant.device@1"],
  name: "Reading lamp",
  tags: { room: ["Living room"], integration: ["hue"] },
  outputs: {
    manufacturer: { value: "Signify" }, model: { value: "LCA001" }, softwareVersion: { value: "1.122.2" },
  },
}
```

- **`integration` is where its entities come from**, together with what the device itself says. A device can therefore have several.
- **The ID is Home Assistant's own ID of the device.** It cannot be read, but a device has no other that is unique. The name is what people see.
- **Entities get the tag `device-id`** with the whole ID of the device object, `home-assistant/device/4f1c...`, so that a query finds everything that belongs to a device. Two devices can have the same name, so the tag `device` is not enough.
- A child device has the tag `device-id` with the ID of its parent. Home Assistant calls it `parent_device_id`. That a device is connected through another, such as a bridge, is something else and is not shown.

**This part must be easy to remove**, since it is not certain that it is useful. It is one module that makes the device objects and adds the tag `device-id`. Nothing else in the plugin, and nothing outside it, may depend on either. The tags `device` and `room` do not come from it, and stay.

## When something is missing

| Situation | What the object shows |
| --- | --- |
| `unknown` | The output has no value. The patch is `{ value: null }`, which removes it |
| `unavailable` | The last value stays, as for an offline object, and `error` says "Home Assistant has no contact with it" |
| No connection to Home Assistant | The same on every object: "No connection to Home Assistant". The plugin's own object says why |
| The value does not fit its value type | The output has no value, and `error` says what was received: `state: Home Assistant sent "broken", which is not a number` |
| The entity is removed | The object is removed |
| Entities are missing after Home Assistant has restarted | They say "Home Assistant has no contact with it", and are removed when it says that it has finished starting, not before |

**The plugin's own object** is `plugin/home-assistant`, which F1 owns. The plugin must still be able to say "No answer from 10.0.0.5" there. It may therefore [set the outputs of its own plugin object](protocol.md#inputs-calls-and-errors-on-objects).

## Switching lamps

A lamp has the input `on`, and `brightness` if it can be dimmed. Nothing else has inputs yet, not even other objects with `switchable@1`.

| Input | Command |
| --- | --- |
| `on` | `light.turn_on` or `light.turn_off` |
| `brightness` | `light.turn_on` with the brightness, converted from 0 to 100 % into 0 to 255. A value above 0 becomes at least 1 |

- **There is no setting for it.** Agreed: switching is always allowed. An earlier version of this design had a setting on the plugin's object.
- **The fixed list names both the domain and the service**, because `call_service` alone would allow everything, also restarting Home Assistant. Every command names exactly one entity.
- **Setting the brightness turns the lamp on, and 0 turns it off.** That is how Home Assistant works.
- **The outputs change only when Home Assistant reports it**, never because of the request.
- **A lamp has no inputs while Home Assistant has no contact with it**, or while there is no connection to Home Assistant. Home Assistant [would answer that all is well](research/home-assistant.md#commands) and do nothing.
- If Home Assistant refuses a command, or does not answer within 10 seconds, the `error` of the object says so.

## Connecting

- The address and the token are configuration of the plugin's object. The token is marked `secret`. Until the Explorer exists, they come from `HOME_ASSISTANT_ADDRESS` and `HOME_ASSISTANT_TOKEN` in `.env`.
- **A user of its own in Home Assistant**, without administrator rights, is recommended. The plugin can then be shut out without affecting anything else.
- **The plugin itself limits what it can do**, because Home Assistant cannot limit a token. The code that sends commands has a fixed list: the read commands, and the two that [switch lamps](#switching-lamps).
- When the connection is lost, the plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute. It keeps running, and F1 does not have to restart it.
- **A connection can be lost without a word**, such as when the network fails. The plugin therefore sends a ping every 30 seconds, and gives up the connection if nothing has been heard since the one before.
- **Wrong settings are not tried again.** Home Assistant can shut out a computer that fails to log in several times. The plugin's own object says what is wrong with the address or the token, and F1 must be restarted after `.env` has been changed.
- **How it knows that Home Assistant has finished starting:** `get_config` says `RUNNING`. The plugin asks again each time it gets the event `core_config_updated`, because only an administrator may subscribe to the event `homeassistant_started`.
- When entities, devices or areas change in Home Assistant, the plugin reads the three lists again, at most once a second, and sends only what is different.

## Tests

The plugin's tests start a small fake Home Assistant with made-up entities, and a [test hub](framework-sdk.md#test-hub). Nothing from a real installation is saved in the repo.
