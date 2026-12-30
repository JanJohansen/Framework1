# 01: Four versions to choose from

**What to build:** a prototype with the same three pages in four versions, so that the owner can choose how F1 is to look and which library it uses.

**Blocked by:** nothing

It is throwaway code on the branch `prototype/new-ui`, in `prototypes/new-ui`, with a made-up home and no connection to F1.

- [x] A bar changes the version, the theme and the size, and the address leads to the same view
- [x] Each version has a dashboard, the lamp in the Explorer, and Admin
- [x] Each has two dark themes, which differ in colours, corners, spacing and font
- [x] Each works on a phone
- [x] A lamp and a switch say "On" and "Off" on the dashboard, and all outputs say `true` and `false`
- [x] The assistant says what each was like to make
- [x] The owner has chosen version 4, with some parts of version 1

It is started in the folder `prototypes/new-ui` of the branch with `bun install` and `bun start`, and is then at `http://localhost:4500`.

## What each was like to make

| | Reka UI | Nuxt UI | Vuetify | Without a library |
| --- | --- | --- | --- | --- |
| Lines for the three pages | 397, of them 206 of styles | 157, of them 8 | 197, of them 36 | 336, of them 182 |
| The theme "Ember" | Our variables, and everything follows | Its variables. Colours, corners, spacing and font all follow | Colours in its settings. Corners and font had to be set around it, and the spacing did not follow | Our variables, and everything follows |
| What was a nuisance | Each part needs a component and styles of ours | The styles are classes in the page, so a plugin that is compiled by itself must be read by Tailwind too | Large titles that cut off names, and switches with a colour from Material | Choices and menus need new functions of the browser, tried only in Edge |

The two finished libraries need half as much code. The two others look more like F1, and a plugin can go on writing plain elements.

**For the browser tests:** Reka UI, and so also Nuxt UI, lets nothing behind an open list get the mouse. `click` of `@f1/browser-test` then believes that it has missed, clicks again and closes the list. It must be taught that, if one of them is chosen.
