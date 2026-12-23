# 03: The selected object

**What to build:** Selecting an object shows everything about it on the right, with live values.

**Blocked by:** 01

**Status:** not started

**Design:** [The selected object](../spec.md#the-selected-object), [`describe`](../../../docs/framework-sdk.md#what-an-object-has)

- [ ] `describe` in the SDK puts together what the types and the definition of an object say. A missing object gives `not-found`, and a missing type is left out
- [ ] The panel shows name, ID, description, errors, types, tags, outputs, inputs and calls. What is described but not there right now is dimmed
- [ ] Values are live, with unit and time. A long value is shortened, and can be opened
- [ ] Selecting an object starts no event and no on-demand value. The browser test checks this at the owner
- [ ] An offline object keeps its last values, dimmed, with a line that says that they may be outdated
- [ ] For a missing object, the panel says that it does not exist right now, and is filled in by itself if it appears
- [ ] What is selected is in the web address, so a link opens it, and the back button works
- [ ] Nothing can be changed. Inputs and calls are shown without controls
- [ ] It can be used with a keyboard and on a phone
