# 01: One object for each device

**What to build:** The Home Assistant plugin announces one object for each device that is not disabled, and no object for an entity.

**Blocked by:** none

**Status:** not started

**Design:** [Devices are the objects](../../../../docs/home-assistant.md#devices-are-the-objects), [ADR 0008](../../../../docs/adr/0008-devices-are-the-objects.md)

- [ ] A device that is not disabled is an object `home-assistant/device/<id>` of the type `home-assistant.device@1`, with its name, `room` and `integration` tags
- [ ] No object is made for an entity, and an entity without a device makes nothing at all
- [ ] A test proves this first, then the code makes it pass
