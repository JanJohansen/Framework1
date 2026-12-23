# 03: The selected object

**What to build:** Selecting an object shows everything about it on the right, with live values.

**Blocked by:** 01

**Status:** Done (the phone check is left to the owner, as for ticket 02)

**Design:** [The selected object](../spec.md#the-selected-object), [`describe`](../../../docs/framework-sdk.md#what-an-object-has)

- [x] `describe` in the SDK puts together what the types and the definition of an object say. A missing object gives `not-found`, and a missing type is left out
- [x] The panel shows name, ID, description, errors, types, tags, outputs, inputs and calls. What is described but not there right now is dimmed
- [x] Values are live, with unit and time. A long value is shortened, and can be opened
- [x] Selecting an object starts no event and no on-demand value. The browser test checks this at the owner
- [x] An offline object keeps its last values, dimmed, with a line that says that they may be outdated
- [x] For a missing object, the panel says that it does not exist right now, and is filled in by itself if it appears
- [x] What is selected is in the web address, so a link opens it, and the back button works
- [x] Nothing can be changed. Inputs and calls are shown without controls
- [ ] It can be used with a keyboard and on a phone. The panel uses plain buttons and links, but no test covers the keyboard or the phone yet

**Notes:** `describe` is in `packages/sdk/src/describe.ts`, with tests in `packages/test-hub/test/describe.test.ts`. The panel logic is in `plugins/explorer/src/ui/object-details.ts` (tests in `plugins/explorer/test/`), the view in `ObjectDetails.vue`. The browser test is `apps/server/browser-test/explorer-details.browser.ts`. A second connection under the same name takes over the first one, so the temporary device in that test has its own name (`home.connectAdministrator(name)`). Not built yet: the call outputs and `config` of a type (`describe` gives outputs, inputs and calls only). Those belong to a later ticket if they are needed.
