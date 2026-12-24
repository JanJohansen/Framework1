# 04: Dimming

**What to build:** A lamp that can be dimmed has a slider on the page. Many values in a short time do not leave the lamp far behind.

**Blocked by:** 03

**Design:** [switching lamps](../../../docs/design/home-assistant.md#controlling-devices), [`onInput`](../../../docs/design/framework-sdk.md#owning-objects), [slow clients](../../../docs/design/protocol.md#when-a-client-reads-too-slowly)

- [x] `dimmable-light@1` describes the input `brightness`, and every lamp that can be dimmed has it
- [x] The brightness is converted from 0 to 100 % into 0 to 255, and a value above 0 becomes at least 1. Setting it turns the lamp on, and 0 turns it off
- [x] The function of an input can return a promise. The SDK runs one at a time for each input, and then continues with the latest value and skips the rest
- [x] An owner that reads slowly gets the latest value of each input. Requests are never mixed with the updates that it gets because it subscribes to its own object
- [x] The slider sends when it is released, and stands at 0 for a lamp that is off
- [x] The slider does not move under the finger when the lamp reports something
- [x] After a request, the page that asked says what is under way until the lamp reports it
- [x] The button and the slider can be used with a finger, a mouse and a keyboard, and a screen reader says which lamp they belong to

## Comments

Built 2026-12-23. The tests are `inputs` and `slow-clients` in `packages/test-hub/test`, `switching` in `plugins/home-assistant/test` and `lamp-request` in `apps/web/test`.

The slider was tried in a real browser without a window, against the made-up Home Assistant. It was dragged with the mouse while the lamp reported something else, moved with the keyboard, and dragged with a finger. Each release gave one command.

Settled while building:

- Each press of an arrow key is a release, so it sends a command. While one is being carried out, only the latest of the others is kept.
- While a request is under way, the slider stays where it was released, and the text beside it shows what the lamp reports. The next press of a key therefore starts from the right place.
- The page counts a lamp as finished when it is within 1 % of what was asked for, because each kind of lamp has its own steps.
- For an owner that reads slowly, a patch with several inputs can arrive as one message for each of them.
