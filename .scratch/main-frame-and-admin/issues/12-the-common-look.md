# 12: The common look

**What to build:** Plain elements in a plugin look right without a class, a plugin can change or leave the look, and the user chooses dark, light or the setting of the device.

**Blocked by:** 08, 11

**Status:** ready-for-agent

**Design:** [common look](../../../docs/main-frame.md#common-look), [the spec](../spec.md#the-frame)

- [ ] Buttons, selects, text fields, checkboxes, switches, sliders and tables get the common look, in a cascade layer
- [ ] A plugin's own style wins, and `data-own-look` leaves the common look
- [ ] The CSS of a plugin is limited to the places it fills, also while editing. If Vite cannot do that, the development page says so
- [ ] An icon at the right end of the top bar chooses dark, light, or as the device. Dark is what everyone gets, and the browser remembers the choice
- [ ] Text has a contrast of at least 4.5 in both, and what can be touched is large enough for a finger on a phone
- [ ] The browser test shows that a careless style in one plugin does not reach another
