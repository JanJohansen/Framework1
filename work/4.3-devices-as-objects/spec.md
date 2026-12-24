# Spec: devices as the objects

**Status:** approved by the project owner, 2026-12-24, with [ADR 0008](../../docs/adr/0008-devices-are-the-objects.md). Built, and waits for the owner's review.

**Changed by the owner after it was built,** 2026-12-24. The [design](../../docs/home-assistant.md) has the result:

- Attributes are not shown at all, so ticket 04 was undone.
- The maker, model and software version are the description of the device, and not outputs.
- The description of a port says in words what it is, and not its domain, device class and category.
- The ports are in order of importance.

This is part of step 4 of the [plan](../../docs/plan.md). It changes the [Home Assistant design](../../docs/home-assistant.md), which the owner approved on 2026-12-23. The owner's decisions of 2026-12-24 are:

1. **Entities without a device get nothing:** no object and no port.
2. **Port names** are the entity ID with the dot changed to a dash, such as `light-reading_lamp-on`.
3. **The lamp overview and the Lamps plugin go,** with their browser test.

## Problem Statement

The Explorer lists every entity of a Home Assistant installation as an object. Most are sensor values and diagnostics that nobody handles on their own, so the list, the queries and the Architecture view are crowded. A person thinks of a device, such as a lamp, and wants to find it and switch it there.

## Solution

- The Home Assistant plugin makes **one object for each device** that is not disabled, of the type `home-assistant.device@1`.
- Each entity of a device that has a state gives **ports of that device**, named after the entity. A light has the input `on`, and `brightness` if it can be dimmed. Everything else is an output.
- A light is switched by setting its input on the device. Nothing else is needed.
- The per-entity objects, the Lamps plugin and its page are removed.

## Implementation Decisions

- **Only devices are objects.** An entity without a device is not announced at all. An entity that has a device is found through the device's ports.
- **The device describes its ports itself,** in its `definition`, because a device can have several entities. The shared types such as `switchable@1` are not given to a device.
- **Tags:** the device has `room` and `integration`. `device-id` on entities goes, since entities are no longer objects. The domain, device class and category are in the description of each port.
- **Attributes** stay, as an on-demand output of each entity, named `<entity>-attributes`, with the secrets removed as before.
- **The rules for values, timestamps, missing values and commands** are the ones in the design doc. Only the place where they live changes.
- **The architecture of the plugin** keeps its modules. The entity-object module becomes the module that describes one entity's ports on its device.

## Testing Decisions

- Tests start the fake Home Assistant of the plugin, with made-up devices and entities, as they do now. A test is written first for each change.
- A test proves that an entity without a device makes no object and no port.
- A test proves that switching a light by setting its device's input sends the command to Home Assistant, and that the output changes only when Home Assistant reports it.
- The browser test finds a device in the Explorer and switches its light from the panel.

## Out of Scope

- Entities without a device (decided: left out, see above).
- Changes to the Explorer's views, which already show any object.
- Anything in step 5.4, object UI from plugins.

## Tickets

Each ticket is a tracer bullet. Their order is in the [work list](../README.md#43-devices-as-the-objects).
