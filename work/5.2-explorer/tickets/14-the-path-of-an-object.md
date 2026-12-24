# 14: The path of an object

**What to build:** With an object selected, Architecture shows only who owns it and who uses it. The owner then tries the whole Explorer.

**Blocked by:** 12, 13

**Status:** Done, except the two checks for the owner (own home, phone)

**Design:** [Architecture](../spec.md#architecture), [testing decisions](../spec.md#testing-decisions)

- [x] Only the path of the selected object is lit, with the ports, such as `on` and `brightness`, written on the lines
- [x] The right panel says whether a value is always sent, or only because somebody subscribes
- [x] If nobody uses the object, the view says so
- [x] "Show in Architecture" in the panel of an object changes the part and keeps the object
- [x] An object found with the search stays selected when the part is changed
- [x] Dots move along the lines, and are still if the device asks for less motion
- [x] The browser test goes through the complete example in the spec
- [x] The owner has found an object of their own home, and seen in Architecture which programs use it
- [ ] The owner has tried it on a phone. For the owner to check.

**Notes**

- The browser that shows the panel follows the selected object, so it is not counted as a user of that object in Architecture (`panelClientId`). Without that, "nobody uses it" was never said.
- "How values are sent" is in the object panel: an output is "always sent", or "only while somebody subscribes" when it is an event or an on-demand state (`sendingOf` in `object-details.ts`).
- Dots are drawn along the lit lines, and are not drawn when `prefers-reduced-motion` is set. The browser test does not set that preference, so the check of the reduced case is by reading the code.
- The complete example of the spec is in `apps/server/browser-test/explorer-architecture.browser.ts`. The device D that asks for the lamp is played by the kitchen browser there, which asks in its own test.
