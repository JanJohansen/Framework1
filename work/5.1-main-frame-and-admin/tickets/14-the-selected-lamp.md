# 14: The selected lamp

**What to build:** Selecting a lamp shows its details on the right, and a link can open a certain lamp.

**Blocked by:** 12, 13

**Status:** done

**Design:** [the lamps plugin](../spec.md#the-lamps-plugin)

- [x] The right panel shows the selected lamp, with brightness, room, types and ID, and opens when a lamp is selected
- [x] What is selected is a part of the web address, and a link opens it. An ID that does not exist gives a clear text
- [x] A switch replaces the button. It shows what the lamp reports, and moves only when the lamp has changed
- [x] What was kept from the old page still works: what is under way, errors, offline, and no controls on a lamp that cannot be switched
- [x] The owner has switched a lamp in the new view

## Comments

The owner tried it on 2026-12-23, and it looks good.

Built 2026-12-23. The part `selected` of the browser test tries all of the list above, except for the last one, which is for the owner. It also checks the contrast and the size of what can be touched in the lamps view, with the functions in `usable.ts` that the part `look` uses too.

Settled while building:

- **The slider is only in the panel now.** The list shows the brightness as a number, as in version D.
- **What is under way is the same everywhere.** A lamp can be shown in the list and in the panel at the same time, so both say "Turning on …", whichever switch was used. `use-lamp.ts` holds this for the whole page.
- **A switch in the middle** means that the lamp does not say whether it is on. The word "unknown" is next to it.
- **A lamp that cannot be switched right now** shows "on" or "off" as a word instead of a switch.
- **The text for an ID that does not exist** is in the right panel, so the list can still be used.
- **On a phone, a link to a lamp shows the panel**, which covers the list until it is closed.

Found on the way: the test driver could reload a page before a change after `#` in the address had taken effect. `goTo` now waits for it.
