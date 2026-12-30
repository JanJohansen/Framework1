# Spec: the new UI

F1 becomes more modern, attractive and unified, with themes to choose from. The library, or none, is chosen by looking at the same pages in four versions.

[Research](../../docs/research/ui-libraries.md) · [Main frame](../../docs/design/main-frame.md)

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
- **No amber theme.** The dark one, "Night", is fine. The others are still to be chosen.
- **What fails is highlighted strongly everywhere,** such as with a large triangle. A line of red text is not enough.
- **What waits for the user is highlighted too,** such as a client that wants to be approved.
- **Actions are icons of their own,** and not behind three dots.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Four versions to choose from](tickets/01-four-versions-to-choose-from.md) | Done |
| [02 The version that was chosen](tickets/02-the-version-that-was-chosen.md) | To be tried |
