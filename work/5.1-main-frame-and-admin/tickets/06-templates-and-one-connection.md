# 06: Templates and one shared connection

**What to build:** The author of a plugin fills named slots with ordinary Vue code, and two plugins with a copy of the SDK each share the connection of the page. The test renderer shows it without a browser.

**Blocked by:** None (can start immediately)

**Status:** done

**Design:** [templates](../../../docs/framework-sdk.md#templates), [one connection](../../../docs/framework-sdk.md#one-connection-for-all-plugins-on-a-page), [when one plugin builds on another](../../../docs/architecture.md#when-one-plugin-builds-on-another), [the spec](../spec.md#templates)

- [x] A function in `@f1/sdk/vue` defines a template with a name and a version, and the page provides what is around the slots
- [x] A slot that is left out shows the default, a filled one shows its content, and one that is filled with nothing is empty. Slots can get data from the template
- [x] A template that nobody provides shows a short text, and does not fail
- [x] `f1.navigation@1` and `f1.view@1` are defined, as far as the lamps need them now
- [x] `useF1` finds the connection of the page from a separate copy of the SDK
- [x] Two copies that subscribe to the same thing cause one subscription at the hub, and none after both have gone
- [x] The editor knows the slots and properties of a template

## Comments

Built 2026-12-23. `defineTemplate`, `provideTemplate`, `TemplateSlot`, `NavigationTemplate` and `ViewTemplate` are exported from `@f1/sdk/vue`.

Settled while building:

- **The page and the plugins meet through a name**, `f1:template:<name>` and `f1:connection@1`, which Vue's `provide` and `inject` keep. These names must not change, because plugins contain their own copy of the SDK.
- **The component for one slot is `TemplateSlot`**, with the content, the data and the element around it. It is used by whoever provides a template, and never by a plugin that fills one.
- **`f1.view@1` has only `title` and its content**, and `f1.navigation@1` has everything in the design. The other slots of the view, its properties, and the rest of the web address come with the frame.
- The tests build a real second copy of the SDK, as F1 will do for each plugin, instead of imitating one.

To know in later tickets:

- `provideTemplate` takes the app. A plugin that owns a template, such as the flow editor, will need to provide it for only a part of the page. That is not built.
- A slot counts as filled when it contains a component, even if that component shows nothing.
