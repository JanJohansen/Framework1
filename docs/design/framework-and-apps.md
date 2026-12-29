# The framework and apps design

**Being designed since 2026-12-29, and not built yet.** Framework1 becomes a framework that knows nothing about homes, and the home of the owner becomes one app that is built on it. An orchestrator of agents is the example of another app. What is open is in the [questions](../../plan/questions.md#to-decide), and the work is [part 13.1](../../plan/13.1-the-framework-and-apps/spec.md).

## Decided by the owner

2026-12-29:

- **The framework is** the protocol, the Core DB, the core and the SDK, and it makes no assumptions about the app.
- **The page is a ready-made part** that an app can leave out or replace.
- **The app has a name of its own,** and is not called Framework1. Its name and where its new versions come from belong to the app.
- **The types for homes** are in a package of their own, `@f1/home-types`, which all plugins of the app share.
- **Admin is delivered with the framework, as a plugin,** so that it can be replaced.
- **Plugins are found in a folder** and described by a file. One that is found waits for an administrator, except those in the list of the app.
- **Several instances of a plugin** are taken into account from the start, such as one harness with a configuration for each agent.
- **One repo at first,** with the parts made independent in it. Several repos may come later.

Everything below is proposed, unless it says that it is so today.

## The layers

Each layer knows only those above it in this table.

| Layer | Contains |
| --- | --- |
| **Framework** | Protocol, Core DB, core, SDK, and the hub for tests |
| **Server** | A package that puts the framework together in one program: it opens the database, starts the hub, the plugins and the backups, and serves the page if there is one. The app starts it |
| **Page** | The main frame, the common controls and the loading of the UI of plugins. Optional |
| **Generic plugins** | Admin, Explorer, Flows, Dashboards, History, Notifications and Agents. An app chooses which it wants |
| **App** | A name, a list of plugins, and its own plugins and types |

### Folders

```
framework/        protocol, core-db, core, sdk, server, page, test-hub
plugins/          the generic ones, each with its SDK if it has one
apps/
  home/           what the app is, its docker files, and:
    types/        @f1/home-types
    plugins/      home-assistant, teamspeak, demo
  <another app>/  the same
```

A folder in `apps/` uses only what is public in the other two, and these never use anything in `apps/`. An app can then be moved to a repo of its own.

## An app

One file says what the app is. It is a sketch, and not an agreed interface:

```ts
export default defineApp({
  name: "home",
  title: "…",
  about: "A smart home, with lamps, sensors and rooms",
  mainTag: "room",
  plugins: ["home-assistant", "teamspeak", "admin", "explorer", "flow", "dashboard", "history", "notifications", "agents"],
  required: { admin: "to approve new devices" },
  versions: { repo: "JanJohansen/Framework1", image: "janjohansen/framework1" },
});
```

- **What others need to know is a live object,** `f1/app`, with the title, `about` and `mainTag`. The page and the plugins read it as they read everything else, so none of them is built for a certain app.
- **Each app that runs** has its own data folder, port and process.

### New versions

The mechanism is generic today: the core takes a source of versions, and knows neither Git nor Docker. Only these name this repo: two constants in `published-versions.ts`, the workflow that makes the image, and the Compose file.

- **The two sources stay in the server package,** a Git folder and a published image, and get the repo and the image from the app.
- **A version is a version of the app.** It contains the framework that it was made with, so the user updates one thing. An app in a repo of its own gets a new framework by changing the version that it depends on.
- **The name of the image does not change now.** The home of the owner would otherwise stop getting new versions until its Compose file is edited.

## What is about homes, and where it goes

| What | Today | Proposal |
| --- | --- | --- |
| `light@1`, `switchable@1`, `device@1`, `climate@1` and the like | In the SDK, which does not use them itself | `@f1/home-types`. The names stay, so nothing that is saved changes |
| `rgb-color@1` | In the SDK | Stays, see [below](#why-the-colour-stays) |
| Types for notifications, configuration of plugins and tools for agents | In the SDK | Stay. They are about F1 |
| Names of types, such as "Blinds and garage doors" | A table in the dashboard plugin | [The type says it](#names-of-types) |
| The tag `room` | Known by name in the Explorer, Flows, Dashboards, History and Agents | [Any tag](#tags-instead-of-rooms) |
| "The owner's smart home system" | In the Agents plugin | [The app says it](#agents) |

### Why the colour stays

`light@1` is an object type: it says what a thing is. `rgb-color@1` is a value type, like a number or a text. The page has a control for choosing a colour, and the SDK has functions that write one, and both must know the form of the value. A label or a chart can have a colour too.

It is a convenience and not a necessity. If plugins could bring their own controls for value types, the colour could be in a plugin.

### Names of types

A group on a dashboard finds objects by type, such as all lamps, and its list of types comes from a table in the plugin. **A type that is not in the table cannot be chosen at all,** so an app with other types could not use it.

The definition of a type gets an optional name for one and for several, such as "Lamp" and "Lamps". Without them, the name is made from the ID, as the Explorer does today. The Core DB must accept that a type that is already saved gets a name, which changes nothing in what it means.

### Tags instead of rooms

**The framework has what is needed today.** Any object can have any tags, each with one or more values. They are indexed and found by queries like types, and administrators can add their own. `room` is such a tag, and nothing in the core knows it.

**The Explorer is generic too, but for one thing.** Its filters are made from whatever tags there are: those with few enough values, that do not lead to other objects. Only the line below a name knows `room`.

| Plugin | What knows `room` | Instead |
| --- | --- | --- |
| Explorer | The line below the name | The main tag |
| History | One filter in two lists | A filter for each tag |
| Flows | Grouping in the palette, and finding a replacement when a flow is imported | Grouping by any tag, with the main tag at first. All tags count in the import |
| Dashboards | A filter, and headings for each room in a group | A filter for each tag, and headings by any tag |
| Agents | An argument of `find_objects` | Any tag |

- **The rule of the Explorer moves to the SDK,** so that all plugins offer the same tags.
- **The app names its main tag,** such as `room` or `project`. It is shown below names, and is what lists are grouped by at first. Without one, the type is shown.
- **What is saved goes on working:** dashboards with a room, exported flows, and addresses of the history.

### Agents

Most of the plugin is generic: keys, levels, approval, reading, history and control. Each plugin already brings its own tools and guides, with `agent-tools@2`, so an app adds tools with its own plugins.

What is about homes is the introduction, the texts about control "in the real home", and examples. The introduction comes from `about` of the app, and the rest gets neutral words. The guides of Flows and Dashboards also have examples with lamps, which become neutral.

## Plugins that build on each other

So it is today. A plugin never imports another one, but only its small public SDK, which has names and types and no behaviour.

| Plugin | Is extended by | With what |
| --- | --- | --- |
| Admin | Agents | A part of its own in Admin |
| Explorer | Demo | How its objects look |
| Flows | Demo | How its nodes look |
| Dashboards | History, Flows | How a saved view and a node look on a card |

They also borrow from each other: Flows, Dashboards and History show the properties of an object, which the Explorer offers, and the Explorer and Dashboards have a link that History offers.

**A plugin cannot add new blocks to flows.** It can decide how nodes look, and any object can be a node. New blocks come only from the flow plugin and from scripts.

**A replacement for Admin** has the same name, `admin`, and the app points to its folder instead. Links to `#/admin` then still work, and it should show the parts of other plugins through `@f1/admin-sdk`.

## Plugins that are found

**Today** the list is code, in `installed-plugins.ts`, and each plugin is a dependency of the server.

### Where

| Folder | For |
| --- | --- |
| `plugins/`, and `plugins/` in the app | Those that come with the app |
| `plugins/` in the data folder | Those that somebody has added. They survive a new version of the app |

Each plugin is a folder with the file `f1-plugin.json`. The server looks when it starts, and when an administrator asks for it in Admin. Two with the same name is an error that Admin shows, and the one that comes with the app is used.

### The description file

```json
{
  "name": "hue",
  "title": "Philips Hue",
  "description": "Lamps and switches from a Hue bridge",
  "version": "1.2.0",
  "f1": 1,
  "server": "server.js",
  "ui": "ui/index.ts",
  "instances": "one"
}
```

| Field | Meaning |
| --- | --- |
| `name` | Small letters, digits and `-`. The same as the folder. Types of the plugin begin with it |
| `title`, `description` | What Admin shows |
| `version` | That of the plugin |
| `f1` | The version of what F1 offers plugins, a whole number. F1 does not start a plugin that needs another one, and says so |
| `server` | The program that F1 starts. Left out for a plugin with only UI |
| `ui` | The entry point of its UI. Left out for one without |
| `instances` | `one`, or `several` if it makes sense to have more |

- **It is data and not code,** so F1 can show a plugin without running anything of it.
- **It does not say that the plugin cannot be disabled.** Only the app decides that.
- **A plugin that is added from outside contains all that its server needs,** since nothing is installed for it. F1 compiles its UI, and provides Vue and the SDKs.
- **In the container,** the finished UI of such a plugin must be kept in the data folder, since F1 cannot write in its image.

### From found to running

| State | Meaning |
| --- | --- |
| Found | Admin shows it with its description. **None of its code has run,** and its UI is not compiled |
| Added | An administrator has added it, or it is in the list of the app the first time that the app starts. It runs |
| Disabled | As today |
| Missing | It was added, but its folder is gone. What it has saved is kept |

- **Removing** a plugin stops it. What it has saved is kept unless the administrator chooses otherwise.
- **A plugin can do whatever F1 can do on the computer.** Adding one is to trust whoever made it, and Admin says so.
- **A home that is updated** keeps the plugins that it has, and those that are disabled stay disabled.

### Finding plugins to download

Later. The app would name the addresses of one or more catalogues, each a list of description files with where to download them. Admin puts a downloaded plugin in the folder above, and the rest is the same. One catalogue can be for the generic plugins, and one for each app.

## Several instances of a plugin

**Today** a plugin is one process with one name. Its objects begin with the name, as in `hue/lamp-3`, and so do its types, as in `hue.lamp@1`.

**Proposed:** the plugin and its instances are told apart.

| | Belongs to | Example |
| --- | --- | --- |
| The description, the types and the UI | The plugin | `harness.worker@1` |
| The process, the objects, the configuration, and whether it is disabled or has failed | The instance | `harness-reviewer/…` |

- **The first instance has the name of the plugin,** so the IDs in the home of the owner stay as they are. An administrator names the others when adding them. A name never changes, and is not that of another plugin or client.
- **An instance may define the types of its plugin.** Today, the Core DB only lets the client with exactly that name do it.
- **The configuration needs nothing new,** since each instance has objects of its own.
- **The page loads the UI once,** for all instances.

**An instance is not the only way to have many of something.** One plugin server can own many objects, each with its own configuration, as Flows does. Instances are right when each must be able to fail, be restarted or be disabled by itself. For agents in an orchestrator, both are possible, and the design of that app decides.

**The word "agent" is taken.** In the [glossary](../../GLOSSARY.md), it is an AI program outside F1 that uses it through tools. Those that an orchestrator runs need another word, or the glossary must change.

## Several repos later

The borders above are what makes it possible. It is worth it when a second app is really used and the framework no longer changes together with the apps.

A workspace in VS Code can show folders from several repos in one window, so that everything can be searched and edited together. It does not make the packages find each other. Bun does that inside one repo today, and across repos it needs something else, such as published packages, or links between folders during development. That is to be [investigated](../../plan/questions.md#to-investigate) before the repo is divided.

## What does not change

- The protocol and everything that is saved in the home of the owner.
- `bun start`, the container and the way that F1 is updated, seen from the outside. The version that runs prepares the new one by the paths of its files, and so does the image, so `prepare.ts`, `start.ts` and `main.ts` must be found at their old paths for one version.
