# 06: Templates and one shared connection

**What to build:** The author of a plugin fills named slots with ordinary Vue code, and two plugins with a copy of the SDK each share the connection of the page. The test renderer shows it without a browser.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Design:** [templates](../../../docs/framework-sdk.md#templates), [one connection](../../../docs/framework-sdk.md#one-connection-for-all-plugins-on-a-page), [when one plugin builds on another](../../../docs/architecture.md#when-one-plugin-builds-on-another), [the spec](../spec.md#templates)

- [ ] A function in `@f1/sdk/vue` defines a template with a name and a version, and the page provides what is around the slots
- [ ] A slot that is left out shows the default, a filled one shows its content, and one that is filled with nothing is empty. Slots can get data from the template
- [ ] A template that nobody provides shows a short text, and does not fail
- [ ] `f1.navigation@1` and `f1.view@1` are defined, as far as the lamps need them now
- [ ] `useF1` finds the connection of the page from a separate copy of the SDK
- [ ] Two copies that subscribe to the same thing cause one subscription at the hub, and none after both have gone
- [ ] The editor knows the slots and properties of a template
