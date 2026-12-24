# 0008: Devices are the objects, and their entities are ports

**Status:** accepted by the project owner, 2026-12-24. Built as [plan step 4.3](../plan.md#4-first-working-slice), with its [spec](../../work/4.3-devices-as-objects/spec.md).

## Context

The Home Assistant plugin made one object for every entity with a state, and one for every device. A typical installation has thousands of entities, most of them sensor values and diagnostics. Each one is an object in the Explorer, the Architecture view and every query, so the picture of the home is crowded with things that a person never handles as separate units. A device, such as a lamp or a thermostat, is what people actually look at and control.

## Decision

- **Every device that is not disabled is an object, and an entity is not.** The device object is `home-assistant/device/<id>`, of the type `home-assistant.device@1`.
- **The values and commands of an entity are ports of its device.** An output, input or call is named after the entity, so that it can be told apart from the other entities of the same device.
- **The per-entity objects, the lamp overview and the Lamps plugin are removed.** The Explorer is the place to find a device and to change its inputs and outputs.
- **Shared types such as `switchable@1` are not given to a device.** They describe ports with fixed names, and a device can have several entities. The device describes its ports itself, in its `definition`.

## Consequences

- The Explorer shows far fewer objects. Finding a lamp means finding its device.
- Entities without a device (automations, scripts, the sun, most groups) have no object and no port. This is a trade-off that the owner must accept or change; see the design doc.
- Queries by entity domain, device class or category no longer find anything directly. Later the same day, the owner also took those facts out of the descriptions of the ports, which now say in words what each port is.
- The Architecture view draws devices, which is what the user expects to see.
