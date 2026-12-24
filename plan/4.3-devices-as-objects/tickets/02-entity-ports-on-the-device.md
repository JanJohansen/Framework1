# 02: Entities are ports of their device

**What to build:** The state of each entity of a device is an output of the device, named after the entity, with its value type and description.

**Blocked by:** 01

**As built:** Tickets 03 and 04 were built with it, see their status.

**Design:** [Ports of an entity](../../../docs/design/home-assistant.md#ports-of-an-entity), [Value types of entities](../../../docs/design/home-assistant.md#value-types-of-entities)

**As built:** The ports of the entity that the device is for have the names of the shared types, see [ADR 0009](../../../docs/decisions/0009-shared-types-for-the-main-entity.md). The description of a port says what it measures, and not the domain, device class or category.

- [x] The port is named with the entity ID, with the dot changed to a dash: `sensor.outside` becomes `sensor-outside`
- [x] Its value type and unit are described in the device's `definition`, and the description says the domain, device class and category
- [x] Values, `ts`, `unknown`, `unavailable` and a value that does not fit are handled as before, on the port
- [x] The device's `error` says what is wrong with a port, named by the port
