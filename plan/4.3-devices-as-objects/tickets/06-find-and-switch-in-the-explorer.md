# 06: Find a device and switch its light in the Explorer

**What to build:** The owner can find a device in the Explorer and switch its light from the panel, which is the way lamps are now used.

**Blocked by:** 03, 05

**As built:** The owner's check by hand is open.

**Design:** [ADR 0008](../../../docs/decisions/0008-devices-are-the-objects.md), [Switching lamps](../../../docs/design/home-assistant.md#controlling-devices)

- [x] A browser test searches for a device by name, selects it, sets its light's input and sees the output change
- [x] A test shows that a device with several entities shows each one's ports
- [ ] The owner has checked it by hand
