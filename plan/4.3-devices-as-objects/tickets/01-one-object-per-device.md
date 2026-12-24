# 01: One object for each device

**What to build:** The Home Assistant plugin announces one object for each device that is not disabled, and no object for an entity.

**Blocked by:** none

**As built:** 2026-12-24, except as noted below.

**Design:** [Devices are the objects](../../../docs/design/home-assistant.md#devices-are-the-objects), [ADR 0008](../../../docs/decisions/0008-devices-are-the-objects.md)

- [x] A device that is not disabled is an object `home-assistant/device/<id>` of the type `home-assistant.device@1`, with its name, `room` and `integration` tags. (Already the case before this ticket, and still tested.)
- [x] An entity without a device makes nothing at all: no object, and it is kept only as its last state, so that it gets an object if a device appears later.
- [x] No object is made for an entity **with** a device. Done in ticket 02, and not here: such an entity still got its own object until [ticket 02](02-entity-ports-on-the-device.md) moved it onto its device as ports. Removing them earlier would have broken the lamp and entity behaviour for a whole step, with nothing to switch them with.
- [x] A test proves this first, then the code makes it pass (`an entity without a device makes no object`, in `devices.test.ts`)

**Test fixtures:** the tests about entities now give each entity a device with `withDeviceForEachEntity` (`test/running-plugin.ts`), since an entity without one has no object. Tests that need an entity without a device call `runPlugin` directly.
