# Home Assistant's data

Research, 2026-12-23, for [investigation 9](README.md): what does Home Assistant offer over its network interface, and how are changes received?

**One connection gives everything a plugin needs, without administrator rights.** Three lists describe what exists, and one subscription delivers all values and then only what changes. Three things need care: every state is a text, some attributes contain secrets, and a token cannot be limited to reading.

The sources are the [developer documentation](https://developers.home-assistant.io/docs/api/websocket) and the source code of Home Assistant on 2026-12-23, when the newest release was 2026.12.3. The code was read from the development version, so details can differ from an installed one. The rules were then [tried on a real installation](#trial).

## How it is organised

| In Home Assistant | Is | Source |
| --- | --- | --- |
| Entity | One thing with one state, such as `light.reading_lamp`. The part before the dot is its **domain**. It also has attributes, such as brightness | [Entity](https://developers.home-assistant.io/docs/core/entity) |
| Device | Something physical, or a service. It has one or more entities: a sensor device can have temperature, humidity and battery level | [Device registry](https://developers.home-assistant.io/docs/device_registry_index) |
| Area | A place, such as a room. It can belong to a floor | [Area registry](https://developers.home-assistant.io/docs/area_registry_index) |

- **An entity ID can be changed by the user.** An entity that has a unique ID is kept in a registry, where it also has an internal ID that does not change. An entity without a unique ID [is not in the registry](https://developers.home-assistant.io/docs/entity_registry_index).
- **An entity can have an area of its own.** If it has none, the area of its device applies.
- **A device can now have child devices**, such as the outlets of a power strip, each with an area of its own.
- **Disabled entities have no state**, and are found only in the registry.

## Connecting

The address is `/api/websocket`. The client sends an access token, and then numbered commands ([WebSocket API](https://developers.home-assistant.io/docs/api/websocket)).

| Command | Gives |
| --- | --- |
| `config/entity_registry/list` | Registered entities, with name, device, area, integration and whether they are disabled or hidden |
| `config/device_registry/list` | Devices |
| `config/area_registry/list` | Areas |
| `subscribe_entities` | The state and attributes of every entity, and then every change |
| `get_config` | Among other things, whether Home Assistant is still starting |

- **None of these need an administrator** ([commands](https://github.com/home-assistant/core/blob/dev/homeassistant/components/websocket_api/commands.py), [entity registry](https://github.com/home-assistant/core/blob/dev/homeassistant/components/config/entity_registry.py)). The events that tell about changes in the three lists are also [open to every user](https://github.com/home-assistant/core/blob/dev/homeassistant/auth/permissions/events.py).
- **A long-lived token [is valid for ten years](https://developers.home-assistant.io/docs/auth_api#long-lived-access-token)** and acts as its user. The documentation mentions no token that can only read, so the plugin itself must limit what it does.

## Receiving changes

`subscribe_entities` is what Home Assistant's own page uses. It is not in the documentation, but the [source code](https://github.com/home-assistant/core/blob/dev/homeassistant/components/websocket_api/messages.py) shows the form:

```json
{ "a": { "light.reading_lamp": { "s": "on", "a": { "brightness": 128 }, "c": "...", "lc": 1798034700.12 } } }
{ "c": { "light.reading_lamp": { "+": { "a": { "brightness": 200 }, "lu": 1798034702.5 } } } }
{ "r": ["light.reading_lamp"] }
```

- `a` is added, `c` is changed and `r` is removed. Inside a change, `+` is new or changed, and `-` lists attributes that are gone.
- `s` is the state, `a` the attributes, and `c` who caused it.
- `lc` is when the state last changed, and `lu` when anything last changed, in seconds since 1970. `lu` is left out when it is the same as `lc`.
- The full state and the changes come from one request, so nothing is lost between them.
- **The alternative, `subscribe_events`**, is documented, but sends the whole old and new state every time.
- A measurement that gives the same value as before is not sent.
- **A client that is too slow is disconnected** when [4,096 messages are waiting](https://github.com/home-assistant/core/blob/dev/homeassistant/components/websocket_api/const.py). Messages can be combined if the client asks for it.

## States and attributes

**The state is always a text**, of at most 255 characters, such as `"on"` or `"21.5"`. What it means must be worked out from the domain and the attributes:

| Attribute | Says |
| --- | --- |
| `unit_of_measurement`, `state_class` | A sensor with one of them has [a number](https://github.com/home-assistant/core/blob/dev/homeassistant/components/sensor/entity.py) |
| `device_class` | What is measured, such as `temperature`. The classes `date`, `timestamp`, `uptime` and `enum` are not numbers, and the others are |
| `options` | The possible texts, for a choice |

- **`unavailable`** means that Home Assistant has no contact with the entity. Its other values are then missing, but what describes it, such as the unit, is still there ([source](https://github.com/home-assistant/core/blob/dev/homeassistant/helpers/entity.py)).
- **`unknown`** means that there is contact, but no value yet.
- **During a restart of Home Assistant**, entities appear little by little. When it has started, registered entities that have not appeared are added as `unavailable` ([source](https://github.com/home-assistant/core/blob/dev/homeassistant/helpers/entity_registry.py)).
- **An `event` entity**, such as a doorbell, has the time of the latest event as its state, and [what happened as an attribute](https://developers.home-assistant.io/docs/core/entity/event).

## Lights

A light tells what it can do in `supported_color_modes` ([Light](https://developers.home-assistant.io/docs/core/entity/light)):

| Mode | Can do |
| --- | --- |
| `onoff` | Only on and off |
| `brightness` | Also be dimmed |
| `color_temp` | Also be dimmed, and change between warm and cold white |
| `hs`, `xy`, `rgb`, `rgbw`, `rgbww` | Also be dimmed, and have a colour |

- Brightness is a number from 0 to 255.
- Colour is given in several forms at once, among them hue and saturation, whichever mode the light uses.
- **Brightness and colour have no value while the light is off.**

## Commands

Read in the source code of version 2026.12.3 on 2026-12-23, and not tried on a real installation. The plugin sends only `light.turn_on` and `light.turn_off`.

`call_service` asks Home Assistant to do something, with a domain, a service, a target and data ([source](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/websocket_api/commands.py)):

```json
{ "id": 7, "type": "call_service", "domain": "light", "service": "turn_on", "target": { "entity_id": "light.reading_lamp" }, "service_data": { "brightness": 128 } }
```

- **The answer comes when the service has finished**, and is an error with a text if it failed. The new state comes separately, through `subscribe_entities`.
- **An entity that is `unavailable` is skipped without an error** ([source](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/helpers/service.py)). The answer says that all is well, although nothing happened.
- **`light.turn_on` with a brightness also turns the lamp on, and brightness 0 turns it off** ([source](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/light/services.py)).
- **What a lamp cannot do is left out without an error**, such as brightness for one that can only be switched ([source](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/light/helper.py)).
- **`transition` is in seconds, from 0 to 6553,** and both `light.turn_on` and `light.turn_off` take it. A light that can do it has 32 in `supported_features`, and it is left out for others ([constants](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/light/const.py), [filter](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/light/helper.py)).
- **Only one colour can be in a command,** such as `rgb_color` or `color_temp_kelvin`. Several are refused ([source](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/light/const.py)).
- **The user of the token must be allowed to control the entity**, but does not have to be an administrator.

## Video

Read in the source code of the branch `dev` on 2026-12-31, and not tried on a real camera.

- **Pictures one after another** (MJPEG) are at `/api/camera_proxy_stream/<entity>`, with the token in the header `Authorization` ([source](https://github.com/home-assistant/core/blob/dev/homeassistant/components/camera/__init__.py)). It answers with 503 when the camera is off, and with 502 when it gives nothing. A camera without such pictures, such as one from Reolink, gets stills that are fetched again and again.
- **Smooth video** is HLS. The command `camera/stream` with an `entity_id` and the format `hls` gives the address of a playlist, such as `/api/hls/<secret>/master_playlist.m3u8`. Whoever has the address can see the video without the token.
- **The playlist** has the beginning of the video in `init.mp4`, and up to three finished segments. The latest are divided in parts of about a second, each with `INDEPENDENT=YES` if it can be shown by itself. With `_HLS_msn` and `_HLS_part`, Home Assistant answers when that part is there ([source](https://github.com/home-assistant/core/blob/dev/homeassistant/components/stream/hls.py)).
- **Nothing is compressed again,** so a camera that sends H.265 gives H.265, which not every browser plays.
- **It leaves the camera** 30 seconds after the last question ([constants](https://github.com/home-assistant/core/blob/dev/homeassistant/components/stream/const.py)).

## Secrets in attributes

`image` and `camera` entities have an attribute `access_token`, and an `entity_picture` with the same token in its address. Whoever has it can fetch the picture without logging in. In the trial, two `image` entities and one `camera` had one.

## Trial

Read from the project owner's installation on 2026-12-23, with version 2026.11.0. The code is on the branch `prototype/home-assistant`. It only reads, and printed counts and no names.

| | |
| --- | --- |
| Entities with a state | 815, of which 297 are sensors and 35 are lights |
| Disabled entities | 862 |
| Not in the registry | 3 |
| Devices | 146 |
| Without an area, also through the device | 254 |
| `unavailable` | 214 |
| `unknown` | 75 |
| Size of all states | 213 KB |
| Changes of state in 50 seconds | 247, about 5 per second |
| Changes of only attributes | 1 |
| The sensor that changed most | 18 times, or every 3 seconds |

- **The [rules for value types](../design/home-assistant.md#value-types-of-entities) fit all 526 entities that had a value.** The other 289 were `unavailable` or `unknown`, so their values could not be checked.
- **The first version of the rules gave 131 entities the type text.** After rules for `update`, `notify`, `image` and a few more, 55 are left. Most are sensors that really are text.
- **All 35 lights can be dimmed.** 25 can change colour temperature, and 2 have colours.
- **The amount of data is small:** under 1 KB per second.

One minute on one evening does not show peaks, such as when Home Assistant restarts.

## History

Investigated 2026-12-26 for part 8.4, in the [documentation of the recorder](https://www.home-assistant.io/integrations/recorder/) and the source code of version 2026.11.0, which is what the owner has. Home Assistant keeps two kinds:

| | Every change | Statistics |
| --- | --- | --- |
| Of what | Every entity, unless it is excluded in its settings | Only numbers that have a `state_class` |
| How long | 10 days, unless `purge_keep_days` says otherwise. It is deleted each night | The ones for each hour are not deleted with it |
| What | The state as a text, the attributes, and when | For each hour: average, lowest and highest of a measurement, or the reading at the end for a meter that only counts |
| Asked for with | [`history/history_during_period`](https://github.com/home-assistant/core/blob/2026.11.0/homeassistant/components/history/websocket_api.py) | [`recorder/statistics_during_period`](https://github.com/home-assistant/core/blob/2026.11.0/homeassistant/components/recorder/websocket_api.py), and `recorder/list_statistic_ids` for which there are |

- **None of them needs an administrator,** and they only read. Others in the same file change or delete statistics, and must never be on the list of what the plugin may send.
- **`significant_changes_only` must be `false`,** since it is on from the start and can leave out changes.
- **`minimal_response` and `no_attributes`** make the answer much smaller. They cannot be used where the value is in an attribute, which goes for the brightness of a lamp and for what happened in an event.
- **The first state in an answer is what held when the period began,** and has that time.
- `unavailable` and `unknown` are among the states, so the history also says when nothing was known.

### Trial of the history

On the installation of the owner, 2026-12-26. It only read, and printed counts and no names. About 296 entities have something that F1 suggests to record: 152 numbers, 65 booleans, 42 events, 35 lamps and 2 choices.

| | |
| --- | --- |
| Every change goes back | 10 days |
| Statistics go back | To May 2024 for half of the numbers, and to April 2024 for the oldest |
| Numbers with statistics | 137 of 152: 101 with an average, and 36 with only a reading |
| Statistics in another unit than the entity has now | None |
| Changes of a boolean, a lamp or a choice in 10 days | 22 to 994, answered in under 10 ms |
| Changes of a busy sensor in 10 days | 107,000 to 330,000, answered in 1 to 2 seconds with 4 to 12 MB |
| Statistics for each hour of one number, all of them | 23,000, answered in 0.1 to 0.2 seconds with 2 MB |

- **A large question holds up Home Assistant for everybody.** Another connection waited for up to half a second meanwhile. The size of each question decides it:

| Asked for at a time, of three busy sensors | Longest answer | Longest wait on another connection |
| --- | --- | --- |
| 10 days | 1,074 ms | 489 ms |
| A day | 556 ms | 475 ms |
| 6 hours, with a pause of 0.1 seconds | 35 ms | 7 ms |

- **Ten days of one busy sensor take about 5 seconds in pieces of 6 hours.** Nearly all of that is the pauses.
- **A reading goes down now and then,** in five of the six meters that were looked at 136 to 194 times in 2.6 years, and in the sixth 20 times. Many meters begin from zero, such as each day or week.

### Fetching all of it

A separate F1 with empty data fetched the history of all 381 recorded outputs of the owner, 2026-12-26. It only read.

| | |
| --- | --- |
| Time | 11 minutes, of which nearly all are pauses |
| Size of the history afterwards | 159 MB, with 4.0 million changes and 988,000 hours |
| Wait of another connection to Home Assistant | 1 ms as usual, and under 60 ms for 99 of 100 questions. About a dozen times in all it was 0.3 to 0.8 seconds |
| Looking for what is missing, each minute afterwards | 6 ms, on the thread of the history |
| Compacting it the first time | 1.3 seconds, at most 62 ms at a time. The hours that are older than a year become days, and 473,000 are left |

- **The long waits come when a sensor that was quiet gets busy.** The piece is then long, and has up to 44,000 changes. In pieces of 6 hours, with up to 12,000 changes, the longest wait was 142 ms. A year of statistics made nobody wait more than 17 ms.
- **The averages are the same as those that F1 calculates.** For a day of 102 sensors, 2,277 hours were calculated from every change. The lowest and the highest were the same in all of them, and the average was within 1 % in all but one, which was 2.3 % off.

Later the same day, the pause of 0.1 seconds was replaced by leaving Home Assistant alone for as long as each answer took. A separate F1 was used again, and it only read:

| | Time | Waits over 0.3 seconds on another connection |
| --- | --- | --- |
| Everything, with empty data | 2 minutes | 8 of 3,700 questions, at most 0.8 seconds |
| The same, with never more than 6 hours at a time | 3 minutes | 7, at most 0.55 seconds |
| "Fetch again" with a copy of the history of the owner, which had 4,754 gaps | 80 seconds | None, at most 29 ms |

- **Smaller questions do not prevent the long waits.** They come about as often either way, so their cause is something else than the size of one answer. It is not known what.
- **After "Fetch again", 58 gaps of states are left.** 51 have no length, and 7 go on until now. The other 1,003 are of events, where a time without contact is unknown on purpose.
