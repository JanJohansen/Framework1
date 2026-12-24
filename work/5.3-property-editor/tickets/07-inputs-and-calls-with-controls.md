# 07: Inputs and calls with controls

**What to build:** The panel sets inputs and runs calls, with a control for each, and shows the owner's error next to a refused one.

**Blocked by:** none

**Status:** not started

**Design:** [Inputs, calls and errors](../../../docs/protocol.md#inputs-calls-and-errors-on-objects)

- [ ] An input has a control that fits its type, and setting it sends one patch
- [ ] A call has a field for each argument, and running it shows the result or the error, with its name
- [ ] An input or call that the owner refuses shows the owner's text from `error` next to it
- [ ] Nothing is sent by a control that has not been used
