# Home Assistant plugin design

Status: approved by the project owner, 2026-12-23, and [tried on a real installation](research/home-assistant.md#trial). The first version is built in the [first working slice](../work/4.1-first-working-slice/spec.md), and [switching lamps](../work/4.2-switching-lamps/spec.md) too. **Changed on 2026-12-24** by [ADR 0008](adr/0008-devices-are-the-objects.md): devices are the objects, and their entities are their ports. This is not built yet; the [plan](plan.md#4-first-working-slice) has the step, and its [spec](../work/4.3-devices-as-objects/spec.md) the tickets. The owner's decisions of 2026-12-24 are: entities without a device get nothing, the port names below are used, and the lamp overview and the Lamps plugin go.

The Home Assistant plugin shows the devices of a Home Assistant installation as live objects, and lets their lamps and switches be changed. The facts are in the [research](research/home-assistant.md). "Entity", "device" and "area" are Home Assistant's own words here.

## Devices are the objects

**Every device that is not disabled becomes one object.** An entity does not become an object. An area is only a tag.

```ts
{
  id: "home-assistant/device/4f1c...",
  type: ["home-assistant.device@1"],
  name: "Reading lamp",
  tags: { room: ["Living room"], integration: ["hue"] },
  description: "Signify LCA001, software 1.122.2",
  definition: {
    inputs: { "light-reading_lamp-on": { portType: "state", valueType: "boolean@1", description: "Turns the light on or off" } },
    outputs: {
      "light-reading_lamp-on": { portType: "state", valueType: "boolean@1", description: "Whether the light is on" },
      "light-reading_lamp-brightness": { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, description: "Actual brightness of the light" },
      available: { portType: "state", valueType: "boolean@1", description: "Whether Home Assistant can reach the device" },
    },
  },
  inputs: { "light-reading_lamp-on": { value: true, ts: 1798034700120 } },
  outputs: {
    "light-reading_lamp-on": { value: true, ts: 1798034700120 },
    "light-reading_lamp-brightness": { value: 50.2, ts: 1798034702500 },
    available: { value: true },
    error: { value: [] },
  },
}
```

- **The ID is Home Assistant's own ID of the device.** It cannot be read, but a device has no other that is unique. The name is what people see.
- **`integration` is where its entities come from**, together with what the device itself says. A device can therefore have several.
- **`room` is the area of the device**, or of the entity if the device has none.
- **A child device** is not nested. It is its own object. Home Assistant's `parent_device_id` is not shown.
- **Not persistent**, since the plugin announces the objects again.
- **The device describes its ports itself**, in its `definition`, since a device with several entities has ports that no shared type describes. Its type is only `home-assistant.device@1`.

**Devices are only found by what they are.** A query finds a device by its name, its room, its integration and its tags. It does not find a device by the domain of its entities, since a domain is a fact about a port, not about the device.

## Ports of an entity

Each entity of a device that has a state gives its ports. A port is named after the entity: the entity ID, with the dot changed to a dash, so `light.reading_lamp` becomes `light-reading_lamp`. Port names cannot contain dots, since the address of a port is written with one, as in `outputs.on`. Home Assistant's object IDs contain only letters, digits and underscores, so the names stay readable.

| Kind of entity | Ports | Named |
| --- | --- | --- |
| A light | An input `on`, an input `brightness` if it can be dimmed, and an output for each | `light-reading_lamp-on`, `light-reading_lamp-brightness` |
| A switch or other switchable entity | An input and an output `on` | `switch-coffee-on` |
| Any other entity | One output, `state` | `sensor-outside`, `binary_sensor-door` |

- **An entity with several values has one port for each,** named with the value after the entity, such as `light-reading_lamp-brightness`.
- **The description of the device** says what it is: its maker, model and software version, for example "Signify LCA001, software 1.122.2". These do not change, so they are not outputs.
- **The description of each port** says what the port is, in words, such as "Whether the light is on", "Sets the desired brightness of the light" or, for a sensor, "Temperature measured by the sensor" by its device class. It does not name the domain, device class or category, and it does not change when the entity is renamed.
- **The output `available`** of a device is `false` when Home Assistant cannot reach it, which is when every one of its entities is unavailable or the connection is down. A device without entities has no `available` output.
- **Entities in the category `diagnostic` or `config` keep their ports**, but the Explorer shows them as closed, as it does for debug ports.

### Entities without a device

They get no object and no port. The owner decided this on 2026-12-24. Most of them are automations, scripts, the sun, the weather and groups.

## Value types of entities

These rules apply to each entity's port, as they did to its object's output.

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

Home Assistant sends the texts `on` and `off` for a value with two states. The plugin always turns them into `true` and `false`, also for switchable entities. They stay texts only where they are two of several possibilities, such as a media player that is off, on, idle or playing.

A date and time is accepted only with a time zone, since it could otherwise mean different moments.

- **`ts` is when Home Assistant saw the change.** For the state it is the time when it last changed. A value that goes away also gets the time from Home Assistant, so that the next value is not taken for an older one if the two clocks differ. The `error` output has the time when F1 heard of it. What solves an error can be older than the error itself, and must still replace it, also after the plugin has been restarted.
- **Only what is different is sent.** A port keeps its `ts` when something else on the device has changed.

## Attributes

Each entity has one more output, on demand: `attributes`, named after the entity, such as `light-reading_lamp-attributes`. It is a `json@1`.

- **It has everything Home Assistant says about the entity**, so nothing is hidden because the plugin does not know it. It is on demand, since it can change often and is seldom looked at.
- **Secrets are removed from it.** Cameras and images have an access token there, and in the address of their picture, and everyone connected to F1 could otherwise read it. The plugin leaves out attributes whose name says that they are secret, and addresses that contain a token or a password, also inside lists and nested attributes.
- **An attribute without a value is left out**, since nothing in F1 can have the value `null`.
- **Brightness is converted** from Home Assistant's 0 to 255 into 0 to 100 %, with one decimal.
- **Colour is RGB.** Home Assistant gives it for every lamp with a colour that is on, whichever mode the lamp uses.

## When something is missing

| Situation | What the device shows |
| --- | --- |
| `unknown` | The port has no value. The patch is `{ value: null }`, which removes it |
| `unavailable` | The last value stays, as for an offline object, and `error` says "Home Assistant has no contact with it" |
| No connection to Home Assistant | The same on every device: "No connection to Home Assistant". The plugin's own object says why |
| The value does not fit its value type | The port has no value, and `error` says what was received: `sensor-outside: Home Assistant sent "broken", which is not a number` |
| The device is removed, or all its entities are | The object is removed |
| Devices are missing after Home Assistant has restarted | They say "Home Assistant has no contact with it", and are removed when it says that it has finished starting, not before |

**The plugin's own object** is `plugin/home-assistant`, which F1 owns. The plugin must still be able to say "No answer from 10.0.0.5" there. It may therefore [set the outputs of its own plugin object](protocol.md#inputs-calls-and-errors-on-objects).

## Switching lamps

A light entity has the input `on`, and `brightness` if it can be dimmed. The input of a light on a device is named after the entity, as in the table above. Nothing else has inputs yet.

| Input | Command |
| --- | --- |
| `light-…-on` | `light.turn_on` or `light.turn_off` |
| `light-…-brightness` | `light.turn_on` with the brightness, converted from 0 to 100 % into 0 to 255. A value above 0 becomes at least 1 |

- **There is no setting for it.** Agreed: switching is always allowed. An earlier version of this design had a setting on the plugin's object.
- **The fixed list names both the domain and the service**, because `call_service` alone would allow everything, also restarting Home Assistant. Every command names exactly one entity.
- **Setting the brightness turns the light on, and 0 turns it off.** That is how Home Assistant works.
- **The outputs change only when Home Assistant reports it**, never because of the request.
- **A light has no inputs while Home Assistant has no contact with it**, or while there is no connection to Home Assistant. Home Assistant [would answer that all is well](research/home-assistant.md#commands) and do nothing.
- If Home Assistant refuses a command, or does not answer within 10 seconds, the `error` of the device says so.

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

The plugin's tests start a small fake Home Assistant with made-up devices and entities, and a [test hub](framework-sdk.md#test-hub). Nothing from a real installation is saved in the repo.
