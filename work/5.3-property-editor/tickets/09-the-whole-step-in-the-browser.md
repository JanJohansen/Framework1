# 09: The whole step in the browser

**What to build:** A browser test that goes through the property editor from start to end, as an administrator and as a device.

**Blocked by:** 02, 05, 06, 07, 08

**Status:** mostly done. The browser tests `explorer-configuration`, `explorer-controls` and `explorer-debug` cover most of it. Open: the device view and the owner's refusal, and the owner's hand check.

**Design:** [Testing decisions](../spec.md#testing-decisions)

- [ ] An administrator changes a field, sees the owner's refusal next to it, and corrects it (covered: a value that does not fit is refused next to its field and corrected; the owner's own refusal is not yet tested in the browser)
- [x] An administrator adds a user tag, which the filter finds
- [ ] A device without administrator rights sees the values without controls (open: not reachable from the browser tests yet; by code, see the `canChange` rule)
- [x] An input is set and a call is run from the panel, and the result is shown
- [x] The debug section is closed, and opens read only
- [ ] The owner has tried the editor by hand, for the look and on a phone (for the owner)
