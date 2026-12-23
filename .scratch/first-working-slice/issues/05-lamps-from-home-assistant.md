# 05: Lamps from Home Assistant

**What to build:** The plugin server connects to Home Assistant and announces every lamp as an object that follows the real one. It only reads. The tests use a small fake Home Assistant with made-up lamps at one end, and an SDK client at the other.

**Blocked by:** 03

**Status:** done

**Design:** [Home Assistant plugin](../../../docs/home-assistant.md), [facts about its data](../../../docs/research/home-assistant.md)

- [x] Each entity in the domain `light` becomes an object with the ID, name and tags from the design. The room is that of the entity, or otherwise that of its device
- [x] A lamp has all the shared types that fit what it can do, and `home-assistant.entity@1`
- [x] `on` is a boolean, brightness is 0 to 100 %, colour is RGB and colour temperature is in K
- [x] Timestamps come from Home Assistant
- [x] Changes, new lamps and removed lamps in Home Assistant reach the objects
- [x] `unknown` removes the value. `unavailable` keeps the last one and is explained in `error`, which is empty again when contact returns
- [x] The part that sends commands has a fixed list of read commands and refuses all others. A test shows it
- [x] Address and token come from `HOME_ASSISTANT_ADDRESS` and `HOME_ASSISTANT_TOKEN`. If one is missing, the plugin says which
- [x] The token never appears in a log, an object or an error. A test shows it
- [x] The plugin depends only on the framework SDK, and on the test hub for its tests
- [x] Nothing from a real installation is in the repo

## Comments

Built 2026-12-23, in `plugins/home-assistant`. The tests are `lamps` and `connecting` in its `test` folder, together with the fake Home Assistant.

It was also run once against the real installation, reading only. It announced 35 lamps in 32 ms, all of them dimmable, 25 with colour temperature and 2 with colours. 9 had no contact. None was refused.

To know in later tickets:

- **06:** the process that runs the plugin server is not written yet. `startPluginServer` is given a connected client, the address and the token.
- **10:** `home-assistant.entity@1` has no outputs yet. `attributes` is added there, and the tag `device-class`.
- **11:** the lists of entities, devices and areas are read once. A lamp that is added while the plugin runs therefore has only the tag `domain` until they are read again.
- **11:** when the connection to Home Assistant ends, `onEnd` is called and nothing more happens. The objects do not say so yet.
