# Spec: the new UI

F1 becomes more modern, attractive and unified, with themes to choose from. The library, or none, is chosen by looking at the same pages in four versions.

[Research](../../docs/research/ui-libraries.md) · [Main frame](../../docs/design/main-frame.md) · [The look](../../docs/design/look.md)

## Decisions

By the owner, 2026-12-30:

- **A theme is a set of colours, corners, spacing and font** that each person chooses for their browser. An app says which one it begins with.
- **The flow editor needs no library.**
- **Four versions are compared:** Reka UI, Nuxt UI, Vuetify, and the assistant's own without a library.
- **They show a dashboard, a lamp in the Explorer, and Admin,** in dark and on a phone, with two themes.
- **No time is spent on light colours.** The owner does not use them.
- **"On" and "Off" are only for the state of a lamp or a switch,** as people see it on a dashboard. The output is still a boolean, and is `true` or `false` wherever a value is shown, so that it is plain that it fits "and", "or" and the other blocks.

By the owner, 2026-12-30, after trying the [four versions](tickets/01-four-versions-to-choose-from.md):

- **F1 is built like version 4, without a library,** with some parts of version 1, which are in [ticket 02](tickets/02-the-version-that-was-chosen.md).
- **The navigation stays in the style of today,** and the footer stays.
- **No amber theme.** The dark one, "Night", is fine. Lagoon and Violet are the others.
- **What fails is highlighted strongly everywhere,** such as with a large triangle. A line of red text is not enough.
- **What waits for the user is highlighted too,** such as a client that wants to be approved.
- **Actions are icons of their own,** and not behind three dots.

What the owner approved with version 5, and how it is built, is in the [design](../../docs/design/look.md).

By the owner, 2026-12-30, after seeing the changed version 5:

- **The design is approved,** with all the tickets.
- **The light look is removed.**
- **When it is built, each page is evaluated** as a user sees it: whether it shows the right things and all of them, what only distracts, how one filters, and whether the buttons are clear. That is [ticket 11](tickets/11-the-pages-as-a-user-sees-them.md).

By the owner, 2026-12-31, about the [evaluation](tickets/11-the-pages-as-a-user-sees-them.md):

- **All 22 suggestions are built,** for F1, Home 1 and Agents 1.
- **Showing or hiding a panel never moves the title or the tabs.** The button for it is somewhere else.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Four versions to choose from](tickets/01-four-versions-to-choose-from.md) | Done |
| [02 The version that was chosen](tickets/02-the-version-that-was-chosen.md) | Done |
| [03 What the owner said about version 5](tickets/03-what-the-owner-said-about-version-5.md) | Done |
| [04 Themes to choose from](tickets/04-themes-to-choose-from.md) | Done |
| [05 The signs for what is serious](tickets/05-the-signs-for-what-is-serious.md) | Done |
| [06 Admin in the new look](tickets/06-admin-in-the-new-look.md) | Done |
| [07 Dashboards in the new look](tickets/07-dashboards-in-the-new-look.md) | Done |
| [08 The Explorer in the new look](tickets/08-the-explorer-in-the-new-look.md) | Done |
| [09 The other plugins in the new look](tickets/09-the-other-plugins-in-the-new-look.md) | Done |
| [10 Nothing is left of the old look](tickets/10-nothing-is-left-of-the-old-look.md) | Done |
| [11 The pages as a user sees them](tickets/11-the-pages-as-a-user-sees-them.md) | Done |
| [12 Clear buttons](tickets/12-clear-buttons.md) | Done |
| [13 The title and the tabs stay where they are](tickets/13-the-title-and-the-tabs-stay.md) | Done |
| [14 The same filters everywhere, and the objects of F1 on request](tickets/14-the-same-filters-everywhere.md) | Done |
| [15 Less that distracts](tickets/15-less-that-distracts.md) | Done |
| [16 The rest of the suggestions](tickets/16-the-rest-of-the-suggestions.md) | Done |
| [17 Refusing a client](tickets/17-refusing-a-client.md) | Done |
| [18 Calls and readings in the Explorer](tickets/18-calls-and-readings.md) | Done |
| [19 Progress, tabs and words](tickets/19-progress-tabs-and-words.md) | Done |
| [20 Progress and words everywhere](tickets/20-progress-and-words-everywhere.md) | To be tried |
| [21 A collapsed panel tells of new content](tickets/21-a-collapsed-panel-tells-of-new-content.md) | Done |
| [22 Save only what has changed](tickets/22-save-only-what-has-changed.md) | Done |
| [23 A number typed at a slider](tickets/23-a-number-typed-at-a-slider.md) | Done |
| [24 Established terms instead of our own](tickets/24-established-terms-instead-of-our-own.md) | To be tried |
