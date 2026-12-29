# The framework and apps design

**Proposed 2026-12-29, and not approved or built yet.** Framework1 becomes a framework that knows nothing about homes, and the home of the owner becomes one app that is built on it. The owner asked for it, with an orchestrator of agents as an example of another app. What is open is in the [questions](../../plan/questions.md#to-decide).

## The layers

Each layer knows only those above it in this table.

| Layer | Contains | Today |
| --- | --- | --- |
| **Framework** | Protocol, Core DB, core, SDK and the hub for tests | `packages/`. Knows nothing about homes, except for the shared types in the SDK |
| **Server** | Puts the framework together in one program: opens the database, starts the hub, the plugins and the backups, and serves the page if there is one | `apps/server`, mixed with what belongs to the app |
| **Page** | The main frame with navigation, footer, common controls and the loading of the UI of plugins. Optional | `apps/web` |
| **Generic plugins** | Admin, Explorer, Flows, Dashboards, History, Notifications and Agents. An app chooses which it wants | `plugins/`, with words about homes in several of them |
| **App** | A name, a list of plugins, and its own plugins and types | Does not exist. It is spread over the server, the page and the SDK |

An app without a page is possible: `startServer` already runs without one, and the SDK has everything about Vue in an entry point of its own, `@f1/sdk/vue`.

## What is about homes, and where it goes

| What | Where it is | Proposal |
| --- | --- | --- |
| Shared types such as `light@1`, `switchable@1` and `climate@1` | `@f1/sdk` | A package of their own, `@f1/home-types`. Not in the Home Assistant plugin, since a plugin for Hue needs the same types and may not depend on another plugin. The names stay, so nothing that is saved changes |
| `rgb-color@1` | `@f1/sdk` | Stays. It is a value type with a control of its own, and not only for lamps |
| The types for notifications, configuration of plugins and tools for agents | `@f1/sdk` | Stay. They are about F1 |
| Names of types such as "Blinds and garage doors" | A table in the dashboard plugin | The type itself says what people call it |
| The tag `room` as a filter or heading | Explorer, Flows, Dashboards, History, Agents | The plugins use the tags that the app names, such as `room` for a home and `project` for an orchestrator |
| "The owner's smart home system", and examples with lamps | What the plugins tell AI agents | The app gives a short text about itself, and the examples are neutral |
| "Framework1" and "F1" as the name on the page | `apps/web` | The app gives its name |
| Where new versions come from | `apps/server`, with the address of this repo and its image | Belongs to the app |

## An app

A folder in `apps/`, with one file that says what the app is. It is a sketch, and not an agreed interface:

```ts
export default defineApp({
  name: "home",
  title: "My home",
  about: "A smart home, with lamps, sensors and rooms",
  groupingTags: ["room"],
  plugins: ["home-assistant", "teamspeak", "admin", "explorer", "flow", "dashboard", "history", "notifications", "agents"],
});
```

Each app that runs has its own data folder, port and process.

## Plugins that are found

**Today** the list is code, in `installed-plugins.ts`, and each plugin is also a dependency of the server. An administrator can only disable and enable those in the list.

**Proposed:**

1. A plugin describes itself in a manifest: its name and title, and where its plugin server and its UI are.
2. The server looks for manifests in the folders that the app names.
3. Those in the list of the app are added the first time that it starts. Others are shown in Admin as available, and **none of their code runs** until an administrator adds them.
4. An administrator can remove a plugin again, which stops it. What it has saved is kept unless the administrator chooses otherwise.

A home that is updated keeps the plugins that it has, and those that are disabled stay disabled.

This is the first half of [plugins from outside this repo](../architecture.md#developing-and-deploying-plugins-separately). Downloading a plugin from the page and the fallback with its own Vue are not included.

**One instance of each plugin.** The IDs of objects begin with the name of the plugin, so two Home Assistants at once would need a name for each instance. That is a design of its own.

## What does not change

- The protocol, the database and everything that is saved in the home of the owner.
- `bun start`, the container and the way that F1 is updated, seen from the outside. The version that runs starts the new one by the paths of its files, so files that move must still be found at the old path for one version.
