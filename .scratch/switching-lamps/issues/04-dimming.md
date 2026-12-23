# 04: Dimming

**What to build:** A lamp that can be dimmed has a slider on the page. Many values in a short time do not leave the lamp far behind.

**Blocked by:** 03

**Status:** ready-for-agent

**Design:** [switching lamps](../../../docs/home-assistant.md#switching-lamps), [`onInput`](../../../docs/framework-sdk.md#owning-objects), [slow clients](../../../docs/protocol.md#when-a-client-reads-too-slowly)

- [ ] `dimmable-light@1` describes the input `brightness`, and every lamp that can be dimmed has it
- [ ] The brightness is converted from 0 to 100 % into 0 to 255, and a value above 0 becomes at least 1. Setting it turns the lamp on, and 0 turns it off
- [ ] The function of an input can return a promise. The SDK runs one at a time for each input, and then continues with the latest value and skips the rest
- [ ] An owner that reads slowly gets the latest value of each input. Requests are never mixed with the updates that it gets because it subscribes to its own object
- [ ] The slider sends when it is released, and stands at 0 for a lamp that is off
- [ ] The slider does not move under the finger when the lamp reports something
- [ ] After a request, the page that asked says what is under way until the lamp reports it
- [ ] The button and the slider can be used with a finger, a mouse and a keyboard, and a screen reader says which lamp they belong to
