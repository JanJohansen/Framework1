# 12: The common look

**What to build:** Plain elements in a plugin look right without a class, a plugin can change or leave the look, and the user chooses dark, light or the setting of the device.

**Blocked by:** 08, 11

**Status:** done

**Design:** [common look](../../../docs/main-frame.md#common-look), [the spec](../spec.md#the-frame)

- [x] Buttons, selects, text fields, checkboxes, switches, sliders and tables get the common look, in a cascade layer
- [x] A plugin's own style wins, and `data-own-look` leaves the common look
- [x] The CSS of a plugin is limited to the places it fills, also while editing. If Vite cannot do that, the development page says so
- [x] An icon at the right end of the top bar chooses dark, light, or as the device. Dark is what everyone gets, and the browser remembers the choice
- [x] Text has a contrast of at least 4.5 in both, and what can be touched is large enough for a finger on a phone
- [x] The browser test shows that a careless style in one plugin does not reach another

## Comments

Built 2026-12-23. The part `look` of the browser test has three made-up plugins: one with plain elements, one that changes and leaves the look, and one with careless styles. `apps/web/test/colours.test.ts` measures the contrast of every colour for text on everything that it can lie on.

Settled while building:

- **Vite can limit the CSS while it is edited too**, so the development page needs no warning. The same small Vite plugin, `limit-styles.ts`, does it in both cases. Styles that belong to no plugin and not to the page, such as those of a package that several plugins use, are limited to the places of all plugins.
- **`data-plugin` marks a place** that a plugin fills, and `data-frame` what belongs to the frame inside it. The styles of a plugin therefore do not reach the frame's own parts around its slots, such as its entry in the navigation.
- **Some light colours are darker than in version D**, since the contrast was below 4.5: those for good, warning and bad. Quiet text in dark is a little lighter, for when it lies on something selected.
- **The finished page keeps modern CSS as it is.** Vite replaced `light-dark` with something that did not follow the choice of the user.
- **Headings of the second level** have the common look too, as in version D, so that a panel and a view do not each have to write it.
- **Two classes can be used:** `primary` for the most important button, and `quiet` for one that looks like text. A switch is a checkbox with `role="switch"`.
- **`--f1-control`** is the height of what can be touched. It is larger on a phone.

To know in later tickets:

- `ToolButton.vue` is the icon with a small window, which ticket 15 can use for the tools of plugins.
- What a plugin places directly in `body`, such as with `Teleport`, is outside its places and gets none of its styles. A `popover` or a `<dialog>` that stays where it is written works.
- Only Edge has been tried. `@scope` is needed, which older browsers do not have.
