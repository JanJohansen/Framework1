# 05: Lamps that do not respond

**What to build:** Nobody is offered a button that cannot work, nobody waits for ever, and a request that could not be delivered is forgotten.

**Blocked by:** 04

**Status:** ready-for-agent

**Design:** [switching lamps](../../../docs/home-assistant.md#switching-lamps), [the page in the spec](../spec.md#the-page)

- [ ] A lamp has no inputs while Home Assistant has no contact with it, or while there is no connection to Home Assistant. They return when the contact does
- [ ] If Home Assistant does not answer within 10 seconds, the lamp says so
- [ ] While the plugin is not running, a request gives `offline` at once, also before the lamp is marked offline. It is not carried out when the plugin returns
- [ ] A request that was carried out before is not carried out again when the plugin, the connection to Home Assistant or the connection to F1 returns
- [ ] There is no button and no slider while the page has no connection to F1, or while the lamp is offline
- [ ] 10 seconds after a request, the page shows only the reported state again
