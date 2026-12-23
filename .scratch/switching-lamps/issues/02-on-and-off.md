# 02: Lamps on and off from the page

**What to build:** Each lamp on the page has a button that turns it on and off. The request goes through F1 to Home Assistant, and every open page shows what the lamp then reports.

**Blocked by:** 01

**Status:** done

**Design:** [switching lamps](../../../docs/home-assistant.md#switching-lamps), [how Home Assistant handles commands](../../../docs/research/home-assistant.md#commands), [the page in the spec](../spec.md#the-page)

- [x] `switchable@1` describes the input `on`, and every lamp has it. Other entities have no inputs, and a client that tries to switch an outlet gets `not-found`
- [x] `light.turn_on` and `light.turn_off` are added to the fixed list. Every command names exactly one lamp, and the connection refuses every other command and service
- [x] The outputs change only when Home Assistant reports it
- [x] A test proves the complete example in the spec, with two browsers and the number of commands in each step
- [x] A test proves that Home Assistant has received only read commands after a start, a restart of the plugin and a lost connection, also when a lamp was switched before
- [x] The button says "Turn off" when the lamp is on, and otherwise "Turn on"
- [x] After a request, the page that asked shows "Turning on …" or "Turning off …" until the lamp reports it
- [x] There is no button on a lamp without the input

## Comments

Built 2026-12-23. The tests are `switching` and `connecting` in `plugins/home-assistant/test`, and `lamp-request` in `apps/web/test`.

The page was also tried in a real browser without a window, against the made-up Home Assistant: turning a lamp off with the mouse and on with the keyboard. Nothing has been sent to the real installation.

Settled while building:

- A lamp must have its full name in a command, such as `light.reading_lamp`. The connection refuses `all` and several names with commas, which Home Assistant would accept.
- A query can ask for `inputs.on` of each match, in the same way as for outputs. That is how the page knows whether to show a button.
- The function of an input can return a promise.
