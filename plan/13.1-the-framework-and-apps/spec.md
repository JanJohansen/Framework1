# Spec: the framework and apps

Framework1 can be used for other apps than a home, such as an orchestrator of agents. The home of the owner becomes one app on the framework, and works as before. The [design](../../docs/design/framework-and-apps.md) is proposed 2026-12-29 and not approved, so the tickets are a draft without files of their own. They are written when the [questions](../questions.md#to-decide) are answered.

## What it does

- The framework, the page and the generic plugins contain nothing about homes.
- An app is a folder with a name and a list of plugins.
- Plugins are found by themselves, and an administrator adds those that are wanted.

## Out of scope

- An orchestrator that is really used
- A repo for each app, and publishing the packages
- Downloading plugins from the page, and several instances of one plugin

## Tickets

In this order. The home works after each of them.

| Ticket | Status |
| --- | --- |
| 01 The types for homes are in a package of their own | Draft |
| 02 The type says what people call it, instead of a table in the dashboards | Draft |
| 03 The app decides which tags are used for grouping, instead of `room` | Draft |
| 04 The server is a package, and the home is an app with its own name, plugins and texts | Draft |
| 05 A second, very small app without anything about homes, which the tests start. It shows what is still missing | Draft |
| 06 Plugins are found by their manifest | Draft |
| 07 An administrator adds and removes plugins in Admin | Draft |
