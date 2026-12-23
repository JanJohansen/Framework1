# 02: Lamps on and off from the page

**What to build:** Each lamp on the page has a button that turns it on and off. The request goes through F1 to Home Assistant, and every open page shows what the lamp then reports.

**Blocked by:** 01

**Status:** ready-for-agent

**Design:** [switching lamps](../../../docs/home-assistant.md#switching-lamps), [how Home Assistant handles commands](../../../docs/research/home-assistant.md#commands), [the page in the spec](../spec.md#the-page)

- [ ] `switchable@1` describes the input `on`, and every lamp has it. Other entities have no inputs, and a client that tries to switch an outlet gets `not-found`
- [ ] `light.turn_on` and `light.turn_off` are added to the fixed list. Every command names exactly one lamp, and the connection refuses every other command and service
- [ ] The outputs change only when Home Assistant reports it
- [ ] A test proves the complete example in the spec, with two browsers and the number of commands in each step
- [ ] A test proves that Home Assistant has received only read commands after a start, a restart of the plugin and a lost connection, also when a lamp was switched before
- [ ] The button says "Turn off" when the lamp is on, and otherwise "Turn on"
- [ ] After a request, the page that asked shows "Turning on …" or "Turning off …" until the lamp reports it
- [ ] There is no button on a lamp without the input
