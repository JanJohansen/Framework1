# 05: The property editor

**What to build:** The right panel of an object shows its configuration with a control for each field, and an administrator can save changes.

**Blocked by:** 01, 04

**As built:** Built in `ConfigurationEditor.vue` and `ObjectDetails.vue`, tested in `explorer-configuration.browser.ts`. Two points are open, see the notes.

**Design:** [The property editor](../spec.md#implementation-decisions)

- [x] Each configuration field has a control that fits its value type, with its default and its unit when it has one
- [x] Saving sends one patch of `config`; the controls then show what the owner has
- [x] A value that the owner refuses stays in its control, and the owner's text from `error` is shown next to the button that saves. **As built:** not next to a single field, since the owner gets the whole configuration at once and the text begins with `Configuration:`
- [x] A client that is not an administrator sees the values without controls (by code; not yet checked in the browser, see ticket 09)
- [x] Secret texts show whether they are set, and a new value can be typed in but not read back
