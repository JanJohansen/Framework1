# 05: The property editor

**What to build:** The right panel of an object shows its configuration with a control for each field, and an administrator can save changes.

**Blocked by:** 01, 04

**Status:** not started

**Design:** [The property editor](../spec.md#the-property-editor)

- [ ] Each configuration field has a control that fits its value type, with its default and its unit when it has one
- [ ] Saving sends one patch of `config`; the controls then show what the owner has
- [ ] A value that the owner refuses stays in its control, and the owner's text from `error` is shown next to the field
- [ ] A client that is not an administrator sees the values without controls
- [ ] Secret texts show whether they are set, and a new value can be typed in but not read back
