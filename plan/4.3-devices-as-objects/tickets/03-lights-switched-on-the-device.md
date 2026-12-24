# 03: Lights are switched on their device

**What to build:** A light has the input `on`, and `brightness` if it can be dimmed, both on its device, and setting them sends the command to Home Assistant.

**Blocked by:** 02

**As built:** Built with ticket 02 (the switching tests check the device inputs and the errors).

**Design:** [Switching lamps](../../../docs/design/home-assistant.md#controlling-devices)

**As built:** The light that the device is for has the inputs `on` and `brightness`. Others have the names below.

- [x] The inputs `light-<id>-on` and `light-<id>-brightness` exist on the device of the light, and are described in its `definition`
- [x] Setting one sends `light.turn_on` or `light.turn_off` for that entity only, and the output changes only when Home Assistant reports it
- [x] A light with no contact with Home Assistant has no inputs, as before
- [x] A refused command, or no answer within 10 seconds, shows on the device's `error`
