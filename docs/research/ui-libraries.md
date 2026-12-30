# UI libraries, and how F1 looks today

Research for the [new UI](../../plan/README.md#later), number 31, made 2026-12-30. It answers two questions: what is wrong with how F1 looks today, and which libraries are worth trying on real pages. The owner chooses by looking at those pages, so the suggestions here are not decisions.

**In short:** a library solves the smaller half. It gives good menus, choices, dialogs and tooltips. Most of what makes F1 look dated is that we have no scales for text and spacing, that the same thing looks different from page to page, and that everything has the same weight. That is ours to correct, with any library or none. The suggestion is to try Reka UI, Nuxt UI and Vuetify, beside a fourth version that shows what a better design does without a library.

## How F1 looks today

Judged from 15 pictures of the page with a made-up home, in dark, some also in light and on a phone, and from counting in the 226 components.

**What is good, and should be kept:**

- The frame: navigation, panels and content are easy to understand, and work on a phone.
- Colours are variables nearly everywhere. Outside of the colour picker, only two components have a fixed one, so themes are within reach.
- Dark and light are both complete, and text is easy to read.
- Buttons, fields and tables are plain elements that get their look from one file. A new look for the 336 buttons in 125 components is therefore mostly a change in one place.

**What is not good, the most important first:**

| # | What | Seen where |
| --- | --- | --- |
| 1 | **The same thing has several looks.** Choosing one of several is a filled button in the top bar, an underlined tab in panels, and an outlined button for the period in History. Filters are round menus in the Explorer, and a stack of up to five selects in Dashboards and History | Explorer, History, editing a dashboard |
| 2 | **Going somewhere looks like doing something.** "Objects, Programs, Architecture" look like "Edit" and "Cancel", and are in the same place | The top bar |
| 3 | **There are no scales.** The components have about 35 different font sizes, 28 roundings, 39 gaps and 97 paddings. `--f1-space` exists, and is used alone for 5 gaps. Nobody sees one of these differences, but together they look untidy. A theme that changes spacing or corners would reach only a part of the page | Everywhere |
| 4 | **Everything has the same weight.** Most sizes written in components are between 0.75 and 0.85 rem, and names, headings and values are all half bold. The eye finds no place to begin | The Explorer, Programs, Admin |
| 5 | **One blue does everything:** what is selected, what is on, what can be dragged, the main button and the graph | Dashboards |
| 6 | **Parts of the browser show through:** selects with the menu of the system, wide grey scrollbars on the dark page, and hover texts that come late and never with the keyboard | Everywhere |
| 7 | **A dashboard does not show the home at a glance.** A lamp that is on differs from one that is off only by its switch. There are no icons, the switch has the label "On" beside it, and the doorbell scrolls inside its card | Dashboards |
| 8 | **The Explorer says things twice.** Control and output have the same value side by side, and what has no input has a dash | An object |
| 9 | **Technical text where a person reads:** `client/browser-1bda`, `#ffaa5a`, "0 messages a second, 0 B a second" on each card, and `false` as the largest text on a card | The Explorer, Programs, Dashboards |
| 10 | **Empty pages are only empty,** with a line of text in the corner of a dark page | History, Architecture |
| 11 | **A phone loses a quarter of its height** to the top bar, its second line, the footer and the navigation. In Admin, the buttons of a row are on a line of their own | A phone |

Two of these touch what the owner decided 2026-12-24: booleans are `true` and `false`, and inputs are at the left with outputs at the right. The owner answered the same day: a lamp or a switch may say "On" and "Off" on a dashboard, and every output stays `true` or `false`.

A library helps with 6, and partly with 1. The others are design.

## What F1 demands of a library

- **Only the framework uses it.** The page provides the components to plugins through `@f1/sdk/vue`, as it does with the [controls](../design/main-frame.md#common-look). A plugin then never depends on the library, and it can be replaced. This also avoids a second copy, or [one more version](vue-versions-across-plugins.md) that all plugins must follow.
- **Plain elements still look right,** since plugins write them. Where a library has its own look, ours for plain elements must copy it, or the plugins must be rewritten to use components.
- **A theme can be chosen while the page is open:** colours, corners, spacing and font.
- **Menus are not cut off.** The styles of a plugin [do not reach outside its places](../design/main-frame.md#common-look). A menu that a library moves to `body` must therefore get its look from the framework.
- **A licence that plugin developers can live with.**

## The libraries

Versions and licences are from the npm registry, 2026-12-30.

| | [Reka UI](https://reka-ui.com) 2.13.1 | [Nuxt UI](https://ui.nuxt.com) 4.13.3 | [Vuetify](https://vuetifyjs.com) 4.4.3 |
| --- | --- | --- | --- |
| What it is | Behaviour without a look | A finished, modern look, built on Reka UI | A finished look, Material Design |
| Licence | MIT | MIT | MIT |
| Packages it depends on | 9 | 65, and Tailwind | 1 |
| Weight of 8 parts, compressed | 52 kB, and our styles | 117 kB and 27 kB of styles | 99 kB and 49 kB of styles |
| Look | Ours, entirely | Its own, changed with Tailwind classes | Its own, changed with settings |
| Themes | Our variables | [CSS variables](https://ui.nuxt.com/docs/getting-started/theme/css-variables) for colours and corners | [Themes](https://vuetifyjs.com/en/features/theme/) with colours and variables, changed while the page is open |
| Our plain elements | Stay as they are | Must copy its look | Must copy its look |
| Beside our styles | No conflict, it has none | Brings Tailwind, which also resets plain elements | [All in cascade layers](https://vuetifyjs.com/en/getting-started/upgrade-guide/#layers), so our styles win if the order is set |
| Work for us | The most: each component gets its look from us | Medium | Medium, and more the further we go from Material |
| Risk | It looks only as good as we make it | Tailwind and many packages for everybody who works on the page | F1 looks like an app from Google |

The weight is of a small page that was built with Vite 8.4.5, without Vue: button, switch, slider, select, tabs, dialog, menu and tooltip. Reka UI has no button, so its page has seven. It is on the network of the home, where the code editor is already 12 MB, so the weight should not decide.

**Left out:**

- **PrimeVue 5** needs a [licence key](https://unpkg.com/primevue/LICENSE.md), which is confirmed every year in the free edition, and another licence when others develop with it, as plugins do. This is as it was 2026-12-24.
- **Naive UI** (MIT, 111 kB) sets its themes in JavaScript, and its last version is from August. Vuetify is the stronger of the two with a look of its own.
- **shadcn-vue** is Reka UI with Tailwind, copied into our repo. Nuxt UI shows the same style, and Reka UI the same freedom.
- **Element Plus and Quasar** were not examined further than their version and licence.

## Suggestion

**Reka UI, with a design of our own,** is what fits best on paper: plain elements in plugins keep working, a theme is our variables, and only the hard parts are taken from others. It is also the one where the result depends most on our own design, which is why it must be seen first.

**What to build, as a prototype on a branch of its own.** The same real pages in four versions, with a bar to change between them:

1. **Reka UI,** with a new design.
2. **Nuxt UI,** as it comes, with the colours of F1.
3. **Vuetify,** as it comes, with the colours of F1.
4. **The assistant's version, without a library.** It corrects the table above: one scale for text, spacing and corners, one look for each thing, and dashboards that show the home at a glance.

If 4 is as good as 1, the library is only worth it for menus, choices and tooltips. If 2 or 3 is clearly better, our own design is not good enough, and that is worth knowing before the refactor.

**The pages:** a dashboard, the lamp in the Explorer, and Admin. Together they have cards, controls, lists, filters, tabs, a table and a dialog. Each is shown in dark and on a phone, with two themes. The owner does not use light.

The owner agreed to it 2026-12-30. It is built as [part 15.1](../../plan/15.1-the-new-ui/spec.md).
