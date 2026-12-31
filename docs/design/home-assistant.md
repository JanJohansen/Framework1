# Home Assistant plugin design

Approved by the project owner, 2026-12-23, and [tried on a real installation](../research/home-assistant.md#trial). Changed on 2026-12-24 by [ADR 0008](../decisions/0008-devices-are-the-objects.md): devices are the objects, and their entities are their ports. [ADR 0009](../decisions/0009-shared-types-for-the-main-entity.md) then gave them shared types.

The Home Assistant plugin shows the devices of a Home Assistant installation as live objects, and lets their lamps, switches, settings and buttons be used. The facts are in the [research](../research/home-assistant.md). "Entity", "device" and "area" are Home Assistant's own words here.

## Devices are the objects

**Every device that is not disabled becomes one object.** An entity does not become an object. An area is only a tag.

```ts
{
  id: "home-assistant/device/4f1c...",
  type: ["light@1", "switchable@1", "dimmable-light@1", "device@1"],
  name: "Reading lamp",
  tags: { room: ["Living room"] },
  description: "Signify LCA001, software 1.122.2, through Hue",
  definition: {
    // The types describe `on` and `brightness`.
    outputs: {
      "sensor-reading_lamp_power": { portType: "state", valueType: { type: "number@1", unit: "W" }, name: "Power", description: "Power measured now" },
      available: { portType: "state", valueType: "boolean@1", name: "Available", description: "Whether Home Assistant can reach the device" },
    },
  },
  inputs: { on: { value: true, ts: 1798034700120 }, brightness: {} },
  outputs: {
    on: { value: true, ts: 1798034700120 },
    brightness: { value: 50.2, ts: 1798034702500 },
    "sensor-reading_lamp_power": { value: 4.1, ts: 1798034702500 },
    available: { value: true },
    error: { value: [] },
  },
}
```

- **The ID is Home Assistant's own ID of the device.** It cannot be read, but a device has no other that is unique. The name is what people see.
- **`room` is the area of the device.**
- **A child device** is not nested. It is its own object. The tag `part-of` has the ID of its parent's object, from Home Assistant's `parent_device_id`.
- **A device that is connected through another,** such as an outlet of a power strip or a lamp behind a bridge, has the tag `connected-via` with the ID of the other's object, from `via_device_id`. The Explorer makes a link of it both ways. It is left out when the other device is disabled or not there.
- **Not persistent**, since the plugin announces the objects again.
- **The device describes its ports itself**, in its `definition`, except those that its types describe.

### The types of a device

| The device has | Types |
| --- | --- |
| A light as its main entity | `light@1`, `switchable@1`, and `dimmable-light@1`, `color-temperature-light@1` and `color-light@1` as far as they fit |
| A switch as its main entity | `switchable@1` |
| Several lights, and none of them is the main one | `light@1` |
| A camera, a media player, a cover, a lock, a fan, a siren, a vacuum, a climate or a weather entity, or a button to press | `camera@1`, `media-player@1` and so on, and `push-button@1`. They have no ports |
| Only sensors | `sensor@1`. Most devices also measure something, so it is not given to those that have another of these types, or something to switch |
| Anything | `device@1` |

- **The main entity** is the light or switch that the device is for. [ADR 0009](../decisions/0009-shared-types-for-the-main-entity.md) says how it is found.
- **Settings and diagnostics do not count,** so a robot with the setting "Child lock" is not something that can be switched.
- **A lamp describes its own input `colorTemperature`,** with its warmest and coldest white. The type describes the output only.

**Devices are only found by what they are.** A query finds a device by its types, its room and its other tags. It does not find a device by the domain of its entities, since a domain is a fact about a port, not about the device.

## Ports of an entity

Each entity of a device that has a state gives its ports. Those of the main entity are `on`, `brightness`, `colorTemperature`, `color` and `transition`. Any other port is named after its entity: the entity ID, with the dot changed to a dash, so `light.reading_lamp` becomes `light-reading_lamp`. Port names cannot contain dots, since the address of a port is written with one, as in `outputs.on`. Home Assistant's object IDs contain only letters, digits and underscores, so the names stay readable.

| Type of entity | Ports | Named, when it is not the main one |
| --- | --- | --- |
| A light | An input and an output for each of `on`, `brightness`, `colorTemperature`, `color` and `transition` that it has | `light-reading_lamp-on`, `light-reading_lamp-brightness` |
| A switch | An input and an output `on` | `switch-coffee-on` |
| Another entity that is on or off, such as a fan | An output `on` | `fan-ceiling-on` |
| A number or a choice (`number` and `select`) | An input and an output | `number-coffee_strength` |
| A button | A call without arguments, and no output | `button-reading_lamp_identify` |
| A button on the wall, or anything else that happens (`event`) | An output that is an event | `event-remote_button_1` |
| A camera | An output with what it is doing, and one with its [video](video.md#cameras-in-home-assistant) when Show video is on | `camera-garden`, `camera-garden-video` |
| Any other entity | One output | `sensor-outside`, `binary_sensor-door` |

- **An entity with several values has one port for each,** named with the value after the entity, such as `light-reading_lamp-brightness`.
- **The name of each port is what Home Assistant calls the entity,** or what the user called it, without the name of the device in front: "Power-on level". An entity with several values has its name in front of each: "Left brightness". The entity that the device is for often has no name, and its ports are then called "On", "Brightness" and so on. The ID is never used for a name, since it can be old: a lamp that has been renamed keeps its first ID.
- **No two entities of a device have ports with the same name.** Home Assistant calls both the level of a battery and the warning about it "Battery", so the warning is "Battery low". Any others that are still the same get a number: "Button", "Button 2".
- **The description of the device** says what it is and where it comes from: its maker, model, software version and integrations, for example "Signify LCA001, software 1.122.2, through Hue". These do not change, so they are not outputs, and nobody looks for a lamp by them, so they are [not tags](explorer.md#finding-an-object).
- **The description of each port** says what the port is, in words, such as "Whether the light is on", "Sets the desired brightness of the light" or, for a sensor, "Temperature measured by the sensor" by its device class. It does not name the domain, device class or category, and it does not change when the entity is renamed.
- **What is not explained in Home Assistant is explained by the plugin,** which has a list in [`known-texts.ts`](../../apps/home/plugins/home-assistant/src/plugin-server/known-texts.ts). Home Assistant names a setting such as "On level", but does not say what it does. The list is by integration and by what the integration calls it, and it has been looked up in documentation and code, not guessed. A port keeps the name of the property, and where that is hard to understand, the text begins with what it is in a few words, such as "Brightness when turned on" for "On level". The owner decided that 2026-12-26. Before, those words were the name. What is not in the list says that it is not explained.
- **The output of an update is "Update available",** with the name in front where the integration has one for it: "Zigbee firmware update available".
- **The ports come in order of importance,** and the Explorer shows them in that order. First what the device is for, with lights and switches before sensors, then its settings (`config`), then what is for finding faults (`diagnostic`), and `available` last. A light has `on` first, then brightness, colour temperature, colour and transition time.
- **The output `available`** of a device is `false` when Home Assistant cannot reach it, which is when every one of its entities is unavailable or the connection is down. A device without entities has no `available` output.
- **Settings and diagnostics are ports like the others.** What Home Assistant calls `config` is a [setting](core-db.md#settings), which has a heading of its own. What it calls `diagnostic` has none, and is after the rest.

### Buttons and other events

- **An event entity is an event output,** and its data is what happened, as one of the choices that Home Assistant gives: `multi_press_2`, which is shown as "Pressed twice".
- **It has the time when it happened.** Home Assistant keeps the latest event of each entity as its state. What it says when the plugin starts happened before, and is not sent. A press while there was no contact is sent when the contact returns, with its own time, so that it can be recorded without starting anything.
- **Whether a button is held down right now** is an output beside it, "Button 1 is held down", when Home Assistant knows. Matter has it as "Current switch position", which is 0 or 1, and Home Assistant keeps it among what is for finding faults. For older remotes, it is disabled in Home Assistant, and F1 can only see it when it is enabled there.
- **The choices of all entities have a name** that can be read, since many integrations give them as words in code: "Max plus" for `max_plus`.

### What is recorded

The plugin [suggests](core-db.md#choosing-what-is-recorded) which outputs are recorded, so the home has a history without anybody choosing it. An administrator can choose otherwise.

| Output | Suggested |
| --- | --- |
| A number | Yes |
| True or false, and a choice | Yes |
| An event | Yes |
| A text, a colour, a date, a time or a moment | No |
| A setting (`config`), and what is for finding faults (`diagnostic`) | No, except for a battery |

- **The main entity is recorded by the shared types,** which suggest the same for `on`, `brightness` and `colorTemperature`.
- **The owner's home records 381 of its 916 outputs,** which is about 480,000 entries and 11 MB a day. Nearly all of them come from 11 Shelly devices, whose power, voltage and current change every few seconds. The others change about 5,000 times a day together. An administrator who wants a smaller file turns those off, or lowers `everyEntry` of `policy/numbers`.

### Earlier history

Home Assistant has recorded the home since before F1, and the plugin gives F1 [what it knows](core-db.md#earlier-history) of each output that is recorded.

| | The last 10 days | Before that |
| --- | --- | --- |
| Numbers with statistics | Every change | One entry for each hour, with the average, the lowest and the highest |
| Everything else | Every change | Nothing, since Home Assistant has nothing |

- **The values are made by the same code as the live ones,** so an earlier value has the same form and unit. While Home Assistant says `unavailable` or `unknown`, or nothing, the output stays what it was, as it [does live](#when-something-is-missing).
- **A meter that only counts** has just its reading at the end of each hour. The reading before is the lowest, the reading after is the highest, and the middle is the average. When it has begun again from zero, only the new reading counts. The owner decided it, 2026-12-26.
- **It asks for a little at a time,** since [a large question holds up Home Assistant](../research/home-assistant.md#trial-of-the-history) for everybody: 6 hours of one entity, more when the answers are small and less when they are large. After each answer, it leaves Home Assistant alone for as long as the answer took, so that small questions come quickly and Home Assistant is never busy with it for more than half of the time. Statistics are asked for a year at a time. [All of the home of the owner](../research/home-assistant.md#fetching-all-of-it) took 2 minutes and 159 MB.
- **It takes for granted that every change is kept for 10 days,** as Home Assistant does unless it is told otherwise. If it has been told to keep them longer, F1 gets the averages for what is older than 11 days. If they are kept for a shorter time, the averages are used from there.
- **An output has no gap after its first value that is known.** What it was when a gap began comes from the answers, or from what F1 had recorded before. In the hours, only the average is known, so an output with an average stays at that of the last hour. The owner decided it, 2026-12-26. An event is no state, so it is unknown whether it happened while there was no contact.
- **What a lamp can do is taken from how it is now,** since Home Assistant does not record it.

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
| `input_button`, `scene`, `datetime`, and sensors with a point in time | `date-time@1` |
| `image`, `notify`, `tts`, `stt`, `conversation` and `ai_task`, which show when they were last used or updated | `date-time@1` |
| `date`, and sensors with a date | `date@1` |
| `time` | `time@1` |
| `event`, which is an event and not a state | `enum@1` with what can happen. `string@1` if Home Assistant does not say, see [buttons](#buttons-and-other-events) |
| The rest | `string@1` |

Home Assistant sends the texts `on` and `off` for a value with two states. The plugin always turns them into `true` and `false`, also for switchable entities. They stay texts only where they are two of several possibilities, such as a media player that is off, on, idle or playing.

A date and time is accepted only with a time zone, since it could otherwise mean different moments.

- **`ts` is when Home Assistant saw the change.** For the state it is the time when it last changed. A value that goes away also gets the time from Home Assistant, so that the next value is not taken for an older one if the two clocks differ. The `error` output has the time when F1 heard of it. What solves an error can be older than the error itself, and must still replace it, also after the plugin has been restarted.
- **Only what is different is sent.** A port keeps its `ts` when something else on the device has changed.

## Attributes

Attributes are not shown. Home Assistant has many of them, most change often, and most are for its own screens. Only what F1 needs has a port, such as the brightness of a lamp. Since no attribute is an output, nothing in them can reach the Explorer, and that includes a token in the address of a camera's picture.

- **Brightness is converted** from Home Assistant's 0 to 255 into 0 to 100 %, with one decimal. While a lamp is off, Home Assistant gives none, and it is 0.
- **The colour temperature and the colour of a lamp stay what they were** while the lamp is off, since Home Assistant does not say them then. That is the same as for [everything that is missing](#when-something-is-missing).
- **The brightness that a Matter lamp takes by itself is also in percent,** when it is turned on and when it gets power again. Home Assistant has it from 0 to 254, and 255 when nothing is set. That is a port of its own, "On level resume last", which is on or off, and the percentage is empty while it is on. Turning it off gives full brightness until another is chosen.
- **Colour is RGB.** Home Assistant gives it for every lamp with a colour that is on, whichever mode the lamp uses.

## When something is missing

| Situation | What the device shows |
| --- | --- |
| `unknown` | The last value stays. There is none when there has never been one |
| `unavailable` | The last value stays, as for an offline object, and `error` says "Home Assistant has no contact with it", once if it is so for all entities of the device |
| No connection to Home Assistant | The same on every device: "No connection to Home Assistant". The plugin's own object says why |
| The value does not fit its value type | The last value stays, and `error` says what was received: `Temperature: Home Assistant sent "broken", which is not a number` |
| All entities of the device are removed | The device stays, without ports |
| The device is removed or disabled | The object is removed |
| Devices are missing after Home Assistant has restarted | They say "Home Assistant has no contact with it", and are removed when it says that it has finished starting, not before |

**An output is a state, so it stays what it was last** until Home Assistant says another. The owner decided it, 2026-12-26. `available` and `error` say that the value can be old. It also goes for a moment, such as the next alarm of a phone: when none is set any more, the last one stays.

When the plugin starts, an output without a value gets back what F1 has recorded as its last, with the time from then, so that a restart leaves no gap in a graph. The plugin then asks Home Assistant whether it was changed meanwhile. What is not recorded has none until Home Assistant says it. Neither have the brightness that a Matter lamp takes by itself and a button that is held down, whose values are made from those of Home Assistant.

**The plugin's own object** is `plugin/home-assistant`, which F1 owns. The plugin must still be able to say "No answer from 10.0.0.5" there. It may therefore [set the outputs of its own plugin object](protocol.md#inputs-calls-and-errors-on-objects).

## Controlling devices

Lights, switches, numbers and choices have inputs, and buttons are calls. The other domains, such as covers, locks and climate, can only be read so far.

| Input or call | Command |
| --- | --- |
| `light-…-on`, or `on` | `light.turn_on` or `light.turn_off` |
| `light-…-brightness`, or `brightness` | `light.turn_on` with the brightness, converted from 0 to 100 % into 0 to 255. A value above 0 becomes at least 1 |
| `light-…-colorTemperature`, or `colorTemperature` | `light.turn_on` with `color_temp_kelvin`, within what the lamp can do |
| `light-…-color`, or `color` | `light.turn_on` with `rgb_color` |
| `light-…-transition`, or `transition` | None by itself. It is in every later command to the lamp, in seconds |
| `switch-…-on`, or `on` | `switch.turn_on` or `switch.turn_off` |
| `number-…` | `number.set_value`, within the limits that Home Assistant gives |
| `select-…` | `select.select_option` |
| `button-…` | `button.press` |

The short names are those of the [main entity](../decisions/0009-shared-types-for-the-main-entity.md) of the device.

- **There is no setting for it.** Agreed: controlling is always allowed. An earlier version of this design had a setting on the plugin's object.
- **The fixed list names both the domain and the service**, because `call_service` alone would allow everything, also restarting Home Assistant. Every command names exactly one entity, of the same domain as the service.
- **A button that restarts, updates or resets a device is left out,** so that nobody presses it by mistake. It is known by its device class (`restart` or `update`) or by its ID (`restart`, `reboot` or `factory_reset`).
- **Setting the brightness, colour temperature or colour turns the light on, and a brightness of 0 turns it off.** That is how Home Assistant works.
- **The outputs change only when Home Assistant reports it**, never because of the request. The transition time is the only exception.
- **An entity has no inputs or calls while Home Assistant has no contact with it**, or while there is no connection to Home Assistant. Home Assistant [would answer that all is well](../research/home-assistant.md#commands) and do nothing.
- If Home Assistant refuses to set something, or does not answer within 10 seconds, the `error` of the device says so. For a button, the one who pressed it gets the error.

### One command for a lamp

What is asked of a lamp at the same time is one command, as the owner decided 2026-12-29. A flow that sets `on` and `brightness` otherwise sends two right after each other. Lamps from IKEA with firmware 3.0.21 seem to turn on with the brightness that they had last, and to end with that one, although Home Assistant shows the new one.

- **The first thing that is asked begins 10 milliseconds,** and all that is asked of the same lamp within them is one command. The owner chose the time, since people hear and see what happens within it as simultaneous.
- **Off wins** over what comes together with it.
- **A lamp gets one command at a time.** What is asked while Home Assistant works is put together for the next one, and the latest of each counts. There, what came later decides whether the lamp is on.
- **Only the latest of colour and colour temperature is sent,** since Home Assistant refuses both.
- **When a command is refused,** the error is there for each input that was in it.
- **The transition time** is how long the lamp takes to change, for a lamp that Home Assistant says can do it. It is used in each command that follows, also when the lamp is turned off. Without a value, the lamp decides. Home Assistant never tells it, so the plugin keeps it, and gets it back from what F1 has recorded after a restart. It cannot be made empty again, but 0 changes the lamp at once.

## Connecting

- **The address and the token are configuration** of the object `home-assistant/connection`, which an administrator sets in [Admin](../architecture.md#configuration-of-a-plugin). The token is [secret](../decisions/0017-secrets-are-readable-in-the-database.md). When they are changed, the plugin connects again at once. With another Home Assistant, the devices of the one before are removed.
- **A user of its own in Home Assistant**, without administrator rights, is recommended. The plugin can then be shut out without affecting anything else.
- **The plugin itself limits what it can do**, because Home Assistant cannot limit a token. The code that sends commands has a fixed list: the commands that read, two of them for [earlier history](#earlier-history), the services that [control devices](#controlling-devices), and `camera/stream` for [video](video.md#cameras-in-home-assistant). The same code fetches the video, and nothing else than video. Both are refused while the setting Show video is off, which it is from the start.
- When the connection is lost, the plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute. It keeps running, and F1 does not have to restart it.
- **A connection can be lost without a word**, such as when the network fails. The plugin therefore sends a ping every 30 seconds, and gives up the connection if nothing has been heard since the one before.
- **Wrong settings are not tried again.** Home Assistant can shut out a computer that fails to log in several times. The plugin's own object says what is wrong with the address or the token, and the plugin tries again when they have been changed.
- **How it knows that Home Assistant has finished starting:** `get_config` says `RUNNING`. The plugin asks again each time it gets the event `core_config_updated`, because only an administrator may subscribe to the event `homeassistant_started`.
- When entities, devices or areas change in Home Assistant, the plugin reads the three lists again, at most once a second, and sends only what is different.

## Tests

The plugin's tests start a small fake Home Assistant with made-up devices and entities, and a [test hub](framework-sdk.md#test-hub). Nothing from a real installation is saved in the repo.
