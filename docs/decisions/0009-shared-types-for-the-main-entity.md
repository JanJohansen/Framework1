# 0009: The entity that a device is for has the ports of the shared types

**Status:** accepted by the project owner, 2026-12-24. It replaces the point about shared types in [ADR 0008](0008-devices-are-the-objects.md).

## Context

A shared type promises ports with fixed names: whatever has `switchable@1` has an input and an output `on`. ADR 0008 gave devices no shared types, since their ports are named after their entities, such as `light-reading_lamp-on`, and a device can have several. As a result, nobody could find all lamps, or everything that can be switched. Every device had only the type `home-assistant.device@1`, which says where it comes from and not what it is.

It must be settled before history is recorded, since values are kept under the ID of the object and the name of the port.

## Decision

- **One entity of a device can be its main entity:** the light or switch that the device is for. Its ports have the names of the shared types, `on`, `brightness`, `colorTemperature` and `color`, and the device has those types. All other entities keep ports that are named after them.
- **Which one it is follows from what is registered in Home Assistant,** and neither from its state nor from a name that the user has given, so that a port keeps its name. A light comes before a switch. It is the one that Home Assistant gives no name of its own, or else the only one there is. An only switch with a name must have a plain one, such as "Socket 1", since a switch called "Permit join" is for something else.
- **A device with several lights or switches that all have names has no main entity.** It has `light@1` if it has lights, since that type promises no ports.
- **Every device has `device@1`,** and types without ports say what it is, such as `sensor@1` and `camera@1`. They are shared types in the framework SDK, and not types of the plugin, so that a plugin for Hue can use the same.
- **The names and descriptions of a shared type can be changed by anybody who uses it, and the latest count.** They are for people. What a port is still cannot be changed. Without this, F1 would refuse every better text, since the types are saved.

## Consequences

- Everything that can be switched is found with `switchable@1`, whichever plugin it comes from.
- A lamp keeps its ports when its entity gets a new ID in Home Assistant, and so it keeps its history.
- A name that the user has given the main entity is not seen in F1, because its ports are named by the types. The name of the device is shown.
- If a device gets a second light without a name later, it no longer has a main entity, and its ports get new names.
- Two plugins that were built with different versions of the SDK can each change a text back when they start. Nothing but the text is affected.
