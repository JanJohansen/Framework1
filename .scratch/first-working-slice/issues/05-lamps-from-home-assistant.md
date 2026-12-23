# 05: Lamps from Home Assistant

**What to build:** The plugin server connects to Home Assistant and announces every lamp as an object that follows the real one. It only reads. The tests use a small fake Home Assistant with made-up lamps at one end, and an SDK client at the other.

**Blocked by:** 03

**Status:** ready-for-agent

**Design:** [Home Assistant plugin](../../../docs/home-assistant.md), [facts about its data](../../../docs/research/home-assistant.md)

- [ ] Each entity in the domain `light` becomes an object with the ID, name and tags from the design. The room is that of the entity, or otherwise that of its device
- [ ] A lamp has all the shared types that fit what it can do, and `home-assistant.entity@1`
- [ ] `on` is a boolean, brightness is 0 to 100 %, colour is RGB and colour temperature is in K
- [ ] Timestamps come from Home Assistant
- [ ] Changes, new lamps and removed lamps in Home Assistant reach the objects
- [ ] `unknown` removes the value. `unavailable` keeps the last one and is explained in `error`, which is empty again when contact returns
- [ ] The part that sends commands has a fixed list of read commands and refuses all others. A test shows it
- [ ] Address and token come from `HOME_ASSISTANT_ADDRESS` and `HOME_ASSISTANT_TOKEN`. If one is missing, the plugin says which
- [ ] The token never appears in a log, an object or an error. A test shows it
- [ ] The plugin depends only on the framework SDK, and on the test hub for its tests
- [ ] Nothing from a real installation is in the repo
