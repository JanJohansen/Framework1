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

## Tickets

In this order. The home works after each of them, with everything that it has saved.

`bun install` is needed after those that add or move packages, which are 01, 02, 05, 06 and 09.

| Ticket | Status |
| --- | --- |
| [01 The types for homes](tickets/01-the-types-for-homes.md) | Done |
| [02 The plugin template](tickets/02-the-plugin-template.md) | Done |
| [03 Names of types](tickets/03-names-of-types.md) | Done |
| [04 Any tag instead of rooms](tickets/04-any-tag.md) | Done |
| [05 The folders](tickets/05-the-folders.md) | Done |
| [06 Home 1 is an app](tickets/06-home-1-is-an-app.md) | Done |
| [07 The look of an app](tickets/07-the-look-of-an-app.md) | Done |
| [08 Replacing the main frame](tickets/08-replacing-the-main-frame.md) | Done |
| [09 A second app](tickets/09-a-second-app.md) | Done |
| [10 The description file](tickets/10-the-description-file.md) | Done |
| [11 Adding plugins in Admin](tickets/11-adding-plugins-in-admin.md) | Done |
| [12 Several instances](tickets/12-several-instances.md) | Done |
| [13 Controls from plugins](tickets/13-controls-from-plugins.md) | Done |
| [14 Buttons and answers in Admin](tickets/14-buttons-and-answers-in-admin.md) | Done |
| [15 The plugin is called MCP](tickets/15-the-plugin-is-called-mcp.md) | Done |
| [16 The administrator code is in the terminal](tickets/16-the-code-is-in-the-terminal.md) | Done |
| [17 Gentler browser tests](tickets/17-gentler-browser-tests.md) | Done |
| [18 The computer freezes while tests run](tickets/18-the-computer-freezes.md) | Three things are changed, and the owner has not seen it since. To be closed when it stays away |
| [19 The first browser becomes an administrator](tickets/19-the-first-browser-is-an-administrator.md) | To be tried |
