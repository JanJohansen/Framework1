# Spec: the framework and apps

Framework1 can be used for other apps than a home, such as an orchestrator of agents. What F1 does in a home today becomes an app built on top of it, called Home 1, and works as before. The main lines were [decided](../../docs/design/framework-and-apps.md#decided-by-the-owner) 2026-12-29. The rest of the [design](../../docs/design/framework-and-apps.md) is proposed, so the tickets are a draft without files of their own. They are written when the [questions](../questions.md#to-decide) are answered.

## What it does

- The framework, the main frame and the generic plugins contain nothing about homes.
- An app is a folder with a name, an icon, a list of approved plugins, its own plugins and what these share.
- An app can replace the main frame, or leave it out.
- Plugins are found in a folder, and an administrator adds those that are wanted, also several instances of one.

## Out of scope

- An orchestrator that is really used
- Several repos, and publishing the packages
- Finding and downloading plugins from the page
- Calling the agents plugin MCP, which is under [Later](../README.md#later)

## Tickets

In this order. The home works after each of them, with everything that it has saved.

| Ticket | Status |
| --- | --- |
| 01 The types that plugins for homes share are in a package of their own | Draft |
| 02 The type says what people call it, and every type can be chosen for a group on a dashboard | Draft |
| 03 Any tag can be used where only `room` could | Draft |
| 04 The folders are divided in framework, plugins and apps, and the server is a package | Draft |
| 05 Home 1 is an app with its own name, icon, tag to group by, approved plugins and source of new versions | Draft |
| 06 An app can have its own look, replace the main frame, or leave it out | Draft |
| 07 A second, very small app without anything about homes, which the tests start. It shows what is still missing | Draft |
| 08 The demo plugin is a plugin template without anything about homes | Draft |
| 09 Plugins are found by their description file, which says which apps they fit | Draft |
| 10 An administrator adds and removes plugins in Admin | Draft |
| 11 A plugin can have several instances | Draft |
| 12 A plugin can bring a control for its value type | Draft |
