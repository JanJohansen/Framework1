# 05: Lamps that do not respond

**What to build:** Nobody is offered a button that cannot work, nobody waits for ever, and a request that could not be delivered is forgotten.

**Blocked by:** 04

**Status:** done

**Design:** [switching lamps](../../../docs/home-assistant.md#switching-lamps), [the page in the spec](../spec.md#the-page)

- [x] A lamp has no inputs while Home Assistant has no contact with it, or while there is no connection to Home Assistant. They return when the contact does
- [x] If Home Assistant does not answer within 10 seconds, the lamp says so
- [x] While the plugin is not running, a request gives `offline` at once, also before the lamp is marked offline. It is not carried out when the plugin returns
- [x] A request that was carried out before is not carried out again when the plugin, the connection to Home Assistant or the connection to F1 returns
- [x] There is no button and no slider while the page has no connection to F1, or while the lamp is offline
- [x] 10 seconds after a request, the page shows only the reported state again

## Comments

Built 2026-12-23. The tests are `switching` in `plugins/home-assistant/test`, `inputs` in `packages/test-hub/test` and `lamp-request` in `apps/web/test`.

The page was tried in a real browser without a window, against the made-up Home Assistant: a refused command, a lamp that never reported anything, a lost connection to Home Assistant, a request that F1 did not accept, and F1 stopping.

To know:

- When a lamp loses its inputs, what was last asked for goes with them. It is kept when only the plugin restarts.
- After 10 seconds without an answer from Home Assistant, the lamp keeps its button, since the connection may still be there. If it is not, the pings find out within a minute.
