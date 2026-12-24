# 07: Inputs and calls with controls

**What to build:** The panel sets inputs and runs calls, with a control for each, and shows the owner's error next to a refused one.

**Blocked by:** none

**Status:** mostly done. Built in `PortControls.vue`, `FieldControl.vue` and `port-controls.ts`, tested in `explorer-controls.browser.ts`. The owner's text for a refused input is open, see the notes.

**Design:** [Inputs, calls and errors](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [x] An input has a control that fits its type, and setting it sends one patch
- [x] A call has a field for each argument, and running it shows the result or the error, with its name (the error path is by code, not yet in the browser)
- [ ] An input or call that the owner refuses shows the owner's text from `error` next to it (a call's error is shown next to it; an input's refusal is in the object's Errors section, not yet next to the input)
- [x] Nothing is sent by a control that has not been used
