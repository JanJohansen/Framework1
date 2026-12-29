# Spec: the framework and apps

Framework1 can be used for other apps than a home, such as an orchestrator of agents. What F1 does in a home today becomes an app built on top of it, called Home 1, and works as before. The main lines were [decided](../../docs/design/framework-and-apps.md#decided-by-the-owner) 2026-12-29. The [design](../../docs/design/framework-and-apps.md) was agreed on the same day.

## What it does

- The framework, the main frame and the generic plugins contain nothing about homes.
- An app is a folder with a name, an icon, a list of approved plugins, its own plugins and what these share.
- An app can replace the main frame, or leave it out.
- An app has its own look, which reaches the generic plugins too.
- Plugins are found in a folder, and an administrator adds those that are wanted, also several instances of one.

## Out of scope

- An orchestrator that is really used
- Several repos, and publishing the packages
- Finding and downloading plugins from the page
- Calling the agents plugin MCP, which is under [Later](../README.md#later)

## Tickets

In this order. The home works after each of them, with everything that it has saved.

`bun install` is needed after those that add or move packages, which are 01, 02, 05, 06 and 09.

| Ticket | Status |
| --- | --- |
| [01 The types for homes](tickets/01-the-types-for-homes.md) | Not started |
| [02 The plugin template](tickets/02-the-plugin-template.md) | Not started |
| [03 Names of types](tickets/03-names-of-types.md) | Not started |
| [04 Any tag instead of rooms](tickets/04-any-tag.md) | Not started |
| [05 The folders](tickets/05-the-folders.md) | Not started |
| [06 Home 1 is an app](tickets/06-home-1-is-an-app.md) | Not started |
| [07 The look of an app](tickets/07-the-look-of-an-app.md) | Not started |
| [08 Replacing the main frame](tickets/08-replacing-the-main-frame.md) | Not started |
| [09 A second app](tickets/09-a-second-app.md) | Not started |
| [10 The description file](tickets/10-the-description-file.md) | Not started |
| [11 Adding plugins in Admin](tickets/11-adding-plugins-in-admin.md) | Not started |
| [12 Several instances](tickets/12-several-instances.md) | Not started |
| [13 Controls from plugins](tickets/13-controls-from-plugins.md) | Not started |
