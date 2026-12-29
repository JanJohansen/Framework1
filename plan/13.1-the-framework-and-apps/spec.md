# Spec: the framework and apps

Framework1 can be used for other apps than a home, such as an orchestrator of agents. The home of the owner becomes one app on the framework, with a name of its own, and works as before. The main lines were [decided](../../docs/design/framework-and-apps.md#decided-by-the-owner) 2026-12-29. The rest of the [design](../../docs/design/framework-and-apps.md) is proposed, so the tickets are a draft without files of their own. They are written when the [questions](../questions.md#to-decide) are answered.

## What it does

- The framework, the page and the generic plugins contain nothing about homes.
- An app is a folder with a name, a list of plugins, and its own plugins and types.
- Plugins are found in a folder, and an administrator adds those that are wanted, also several instances of one.

## Out of scope

- An orchestrator that is really used
- Several repos, and publishing the packages
- Finding and downloading plugins from the page

## Tickets

In this order. The home works after each of them, with everything that it has saved.

| Ticket | Status |
| --- | --- |
| 01 The types for homes are in a package of their own | Draft |
| 02 The type says what people call it, and every type can be chosen for a group on a dashboard | Draft |
| 03 Any tag can be used where only `room` could | Draft |
| 04 The folders are divided in framework, plugins and apps, and the server is a package | Draft |
| 05 The home is an app with its own name, main tag, texts for agents and source of new versions | Draft |
| 06 A second, very small app without anything about homes, which the tests start. It shows what is still missing | Draft |
| 07 Plugins are found by their description file | Draft |
| 08 An administrator adds and removes plugins in Admin | Draft |
| 09 A plugin can have several instances | Draft |
