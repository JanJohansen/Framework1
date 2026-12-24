# 12: Types that say what a device is

**What to build:** A lamp has the types of F1, such as `light@1`, `dimmable-light@1` and `switchable@1`, so that one can filter by them. "home-assistant.device@1" is gone.

**Blocked by:** None. The owner has [agreed](../spec.md#what-the-owner-answered-before-the-rest-was-built-2026-12-24). It changes [ADR 0008](../../../docs/decisions/0008-devices-are-the-objects.md)

A shared type is more than a word to filter by. It promises ports with fixed names: whatever has `switchable@1` has an input and an output `on`. ADR 0008 gave devices no shared types, because their ports are named after their entities, such as `light-reading_lamp-on`, and a device can have several.

**Agreed:** the entity that a device is for gives its ports the names of the shared types, and the device gets those types. All other entities keep the names they have.

- [ ] A new ADR says how it is decided, and replaces the point about shared types in ADR 0008
- [ ] A device with one light has `on`, `brightness`, `colorTemperature` and `color` as far as the lamp has them, with `light@1`, `switchable@1` and the other types that fit
- [ ] An outlet with one switch has `on` and `switchable@1`. A switch that is only a setting, such as "Child lock", does not count
- [ ] A device with several lights or outlets, where none is the main one, keeps the names of its ports. It has `light@1` if it has lights, since that type promises no ports
- [ ] Every device has the shared type `device@1`, without ports, instead of `home-assistant.device@1`. That it comes from Home Assistant is what its owner says
- [ ] A device that has neither has a type without ports that says what it is: `sensor@1`, `push-button@1`, `media-player@1`, `camera@1`, `cover@1`, `vacuum@1` and others that fit. A device can have several
- [ ] The filter shows a name that can be read, such as "Dimmable light", and the ID of the type on hover
- [ ] A port that a type describes is described in the same way by the device, since F1 refuses an object otherwise. Names and texts count too
- [ ] The filter for the type finds all lamps that can be dimmed, and everything that can be switched
- [ ] The Home Assistant design says how the ports and types of a device are chosen

**Before 5.6 and 5.4.** History is saved under the ID of the object and the name of the port, so recorded values would be lost to a port that gets a new name later. A type can also suggest what is recorded. And in 5.4, a plugin gives UI to a type, so there must be types that say what something is.
