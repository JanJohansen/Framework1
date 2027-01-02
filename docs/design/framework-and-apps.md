# The framework and apps design

**Agreed 2026-12-29.** Framework1 becomes a framework that knows nothing about homes. An app is built on top of it. The first one is Home 1, a home automation app, which is what F1 does today. An orchestrator of AI agents is the example of another app. The work is [part 13.1](../../plan/13.1-the-framework-and-apps/spec.md).

## Decided by the owner

2026-12-29:

- **The framework is** the protocol, the Core DB, the core and the SDK, and it makes no assumptions about the app.
- **The main frame is a built-in part** that an app can leave out or replace.
- **An app has a name of its own.** The home automation app is called Home 1, or H1 for short, which is a working title. Its name, its icon and where its new versions come from belong to the app.
- **Types that several plugins share go in a separate package** of the app that they are for, and not in the SDK of the framework.
- **Admin is delivered with the framework, as a plugin,** so that it can be replaced.
- **Plugins are found in a folder** and described by the file `f1-plugin.json`, which also says which app the plugin is for. A plugin that is found does not run until an administrator approves it. The exceptions are those on a list of approved plugins, which each app comes with.
- **Several instances of a plugin** are taken into account from the start.
- **Plugins can bring their own controls** for value types.
- **The demo plugin becomes a plugin template,** which a new plugin is made from.
- **The folders** are `framework/`, `plugins/` and `apps/`.
- **An app gives the name of one tag** that lists are grouped by at first, in `groupBy`.
- **An orchestrator gets its agents from a plugin that is a factory.** Instances of a plugin are for what an administrator sets up.
- **The packages of an app begin with its name,** such as `@home/sdk`.
- **F1 keeps the page loader,** and an app can give its own look, controls, screen for approval and main frame.
- **One repo at first,** with the parts made independent in it. Several repos may come later.

Below, "today" is how it was when this was agreed.

## The layers

Each layer knows only those above it in this table.

| Layer | Contains |
| --- | --- |
| **Framework** | Protocol, Core DB, core, SDK, and the hub for tests |
| **Server** | A package that puts the framework together in one program: it opens the database, starts the hub, the plugins and the backups, and serves the main frame if there is one. The app starts it |
| **Main frame** | The top bar, the navigation, the panels and the footer, with the common controls and the loading of the UI of plugins. Optional, and an app can [replace it](#replacing-the-main-frame) |
| **Generic plugins** | Admin, Explorer, Flows, Dashboards, History and Notifications, and the plugin template. An app chooses which it wants |
| **App** | A name, a list of approved plugins, its own plugins, and what these share |

### Folders

```
framework/        protocol, core-db, core, sdk, server, main-frame, test-hub, browser-test
plugins/          the generic ones, each with its SDK if it has one
  plugin-template/  what a new plugin is made from
apps/
  home/           Home 1: what the app is, its icon and docker files, and:
    sdk/          @home/sdk, what the plugins of the app share: types, and later common code
    plugins/      home-assistant, teamspeak, mcp
  orchestrator/   Agents 1, an app for teams of AI agents. Its plugins are the generic ones
  print-shop/     a small made-up app, see below
  <another app>/  the same
```

- **A folder in `apps/` uses only what is public in the other two,** and these never use anything in `apps/`. An app can then be moved to a repo of its own.
- **The app has one shared package,** for types and common code alike. It is called an SDK as the small packages of plugins are, and is divided only if it grows.
- **The packages of an app begin with the name of the app** and not with `@f1/`, since they are not a part of F1: `@home/sdk` and `@home/home-assistant`. Each app has its `sdk` folder and its `@<app>/sdk`. It cannot be `app-sdk` for all, since two packages in one repo cannot have the same name, and an import would not say which app it belongs to.
- **The folder is called `home`,** which is also the name of the app in code. "Home 1" is only what people see, so it can be changed at any time.

## An app

One file says what the app is, `src/app.ts` in its folder. The programs of the server get its path, as `bun framework/server/src/start.ts apps/home/src/app.ts`, so the framework never names an app. How it is today:

```ts
export default defineApp({
  name: "home",
  title: "Home 1",
  shortTitle: "H1",
  iconFolder: `${import.meta.dir}/../icons`,
  groupBy: "room",
  folder: `${import.meta.dir}/..`,
  pluginFolders: [`${import.meta.dir}/../plugins`, `${import.meta.dir}/../../../plugins`],
  approvedPlugins: ["home-assistant", "teamspeak", "admin", /* … */],
  required: { admin: "to approve new devices" },
  versions: { image: "janjohansen/framework1", repo: "JanJohansen/Framework1" },
});
```

| Field | Meaning |
| --- | --- |
| `name` | What the app is called in code, and in the manifests of plugins. It never changes |
| `title`, `shortTitle` | What people see: in the tab of the browser, in the top bar, on the screen for approval, and when the app is installed on a phone |
| `iconFolder` | A folder with `icon.svg` and the pictures that `tools/make-icons.ts` makes from it, which phones want. Without it, the app has no icon |
| `groupBy` | The [name of the tag](#tags-instead-of-rooms) that lists are grouped by at first |
| `hasPage` | `false` for an app [without a page](main-frame.md#another-main-frame). Otherwise it is left out |
| `folder` | The folder of the app. A plugin that somebody adds gets the SDKs that are among its dependencies |
| `pluginFolders` | Where the plugins are that [come with the app](#where) |
| `approvedPlugins` | The names of those that run without asking anybody |
| `required` | Those that cannot be disabled, and why |
| `themes` | The [themes](#one-look-for-everything) that somebody can choose between, with a `key`, a `title` and a `file` for each. The first is what everyone begins with. Without it, the app has those of F1, which are `usualThemes` |
| `uiFile` | The entry point of the [UI of the app](#the-ui-of-an-app), which can replace some parts of the page. Optional |
| `port`, `dataFolder` | Where it runs and saves when the environment does not say. An app that runs beside Home 1 needs both |
| `versions` | Where new versions come from |

- **What others need to know is a live object,** `f1/app`, with the titles, the icon and `groupBy`. Plugins read it with `appFrom` of the SDK, so none of them is built for a certain app.
- **The page has the names and the icon in its first file,** since it shows them before it is connected. The page is built once for all apps, and the server puts them in.
- **Each app that runs** has its own data folder, port and process.

### The print shop

`apps/print-shop` is a second app, which nobody uses. It has printers instead of lamps, a green look, a logo, and departments instead of rooms, together with all generic plugins but the plugin template. `bun run print-shop` starts it at port 4200. Its browser test looks for words about homes in every view, and in what the types say about themselves.

What it showed to be missing, and has been corrected:

- **A port and a data folder of its own** had to be given in the environment. Now the app says them.
- **The help for tests with a browser** belonged to Home 1. It is now `@f1/browser-test`, and `bun run test:browser` finds the tests of all apps.
- **The UI of two apps** was compiled to the same folder, so each threw away that of the other.
- **Some texts were about homes,** such as the names of icons on dashboards and the examples in descriptions.

What is left is that the generic plugins call the platform F1 in some texts, whatever the app is called. See [Later](../../plan/README.md#later).

### Replacing the main frame

The package `main-frame` has two parts:

| Part | What it is | Replaced? |
| --- | --- | --- |
| The page loader | The program that starts in the browser. It is code, and not a Vue component. It connects to F1, handles the approval of the browser, loads the UI of plugins, provides the controls, and keeps the address. Then it shows the main frame | No. It comes with F1, and is the same for all apps |
| The main frame | One Vue component, which decides what is around the views of plugins: the top bar, the navigation, the panels and the footer | Yes |

The page loader shows only two things itself, since they come before the main frame: the screen of a browser that waits for approval, and a line of text while there is no connection.

An app takes the smallest of these that is enough:

1. **Its own name, icon and logo.** The main frame is that of F1.
2. **Its own look.** See [below](#one-look-for-everything).
3. **Its own main frame.** The app gives a Vue component in `mainFrame` of [its UI](#the-ui-of-an-app). The page loader gives it the list of plugins with their UI, which view is open, the notifications and the connection. It must have [places for what plugins fill](main-frame.md#another-main-frame), such as the navigation, the view and the footer, since the UI of the generic plugins would otherwise not be seen.
4. **No main frame.** The app says `hasPage: false`, and makes its own UI or none with the SDK. The UI of plugins is then not used, and nothing is compiled.

### One look for everything

An app wants Admin, the other generic plugins and the screen for approval to look like the rest of it.

Most of the look is in one place, `style.css` of the main frame. It has variables for colours, spacing and rounding, such as `--f1-accent`, and styles for plain elements, such as buttons and fields. All plugins use them, and so does the screen for approval. The controls come from one place too.

- **The app gives its [themes](look.md#themes),** a style file for each, which are loaded after that of F1 and before anything is shown. A theme can change the variables, the font and the styles of plain elements:

  ```css
  :root { --f1-accent: #c06; --f1-radius: 0; }
  body { font-family: "Fira Sans", sans-serif; }
  button { text-transform: uppercase; }
  ```

- **It wins over the look of F1 where both say equally precisely what they are about, and loses to the style of a plugin.** It is in the same cascade layer, and stops at [`data-own-look`](main-frame.md#common-look) too.
- **It is one file.** What it needs from others, such as a font, is written inside it as a `data:` address.
- **The app can [replace a control](#replacing-a-control),** such as the switch, with a component of its own.
- **The app can replace the screen for approval** in its [UI](#the-ui-of-an-app). The page loader still does the approval itself.
- **What a plugin has decided itself is not changed,** such as how Admin is laid out. An app that wants another Admin [replaces it](#plugins-that-build-on-each-other).
- **Plugins have no fixed colours,** so that a look reaches everything it should. Only the control for a colour has them, since what it shows is the colour itself.

### The UI of an app

An app that wants to replace more than styles has a package for it, such as `apps/home/ui`, which is compiled as the UI of a plugin is. The app points to its entry point in `uiFile`:

```ts
import { defineAppUi } from "@f1/sdk/vue";
import Logo from "./Logo.vue";
import Welcome from "./Welcome.vue";

export default defineAppUi({ logo: Logo, approvalScreen: Welcome });
```

| Field | Meaning |
| --- | --- |
| `logo` | What is in the corner of the main frame, instead of the icon and the short title. It gets `isNarrow` when there is room only for something like an icon |
| `approvalScreen` | What a browser shows that has not been approved. It gets the properties in `ApprovalScreen`: the code, whether the browser is disabled, the title, and `enterAdministratorCode` |
| `mainFrame` | The [main frame](#replacing-the-main-frame) |
| `controls` | [Controls](#replacing-a-control) that are used instead of those of F1: `switch`, `slider`, `choice` and `color` |

- **If one of them fails, that of F1 is shown,** so that nobody is shut out. If the whole UI cannot be compiled or loaded, the page is as F1 has it, and says why.
- **Home 1 has no UI of its own,** and no themes of its own. It looks as F1 does.

### Replacing a control

```ts
export default defineAppUi({ controls: { switch: PrintShopSwitch } });
```

- **It gets the properties of the one that it replaces,** which are `ControlProperties` of `@f1/sdk/vue` and what is special about it, such as `min` and `max` for a slider. It emits `update:modelValue`.
- **It is seen everywhere,** in the generic plugins too, since they all use the controls of the SDK and make none of their own. The switches in Admin and in Notifications were plain elements before that.
- **It says with `role` and `aria-label` what it is,** as that of F1 does, so that a screen reader can use it.
- **One that cannot be drawn is replaced by that of F1.** One that fails later says so in its place.
- **Tabs, trees and the editor of a configuration** cannot be replaced. The [look](#one-look-for-everything) reaches them.

### New versions

The mechanism is generic today: the core takes a source of versions, and knows neither Git nor Docker. Only these name this repo: the file of the app, the workflow that makes the image, and the Compose file.

- **The two sources stay in the server package,** a Git folder and a published image, and get the repo and the image from the app.
- **A version is a version of the app.** It contains the framework that it was made with, so the user updates one thing. An app in a repo of its own gets a new framework by changing the version that it depends on.
- **The name of the image does not change now.** The home of the owner would otherwise stop getting new versions until its Compose file is edited.

## What is about homes, and where it goes

| What | Today | Proposal |
| --- | --- | --- |
| `light@1`, `switchable@1`, `device@1`, `climate@1` and the like | In the SDK, which does not use them itself | `@home/sdk`. The names stay, so nothing that is saved changes |
| `rgb-color@1` | In the SDK | Stays, see [below](#controls-for-value-types) |
| Types for notifications and configuration of plugins | In the SDK | Stay. They are about F1 |
| Names of types, such as "Blinds and garage doors" | A table in the dashboard plugin | [The type says it](#names-of-types) |
| The tag `room` | Known by name in the Explorer, Flows, Dashboards and History | [Any tag](#tags-instead-of-rooms) |
| The plugin MCP | Among the generic plugins | Belongs to Home 1, as it is. Another app makes its own when it needs one. The type `mcp-tools@1` stays in the SDK, since Flows and Dashboards bring tools with it and are generic |
| Examples with lamps in the guides of Flows and Dashboards | In these plugins | Neutral examples |

### Controls for value types

The package of the main frame has the controls for the standard value types, such as a switch, a slider and a colour picker. It provides them to plugins, so that they look the same everywhere: the Explorer, Flows and Dashboards use them to set values.

A plugin says how the values of its own value types look:

```ts
export const strength = defineValueType({ name: "pump.strength@1", valueType: { type: "number@1", min: 1, max: 5, step: 1 } });

export default definePluginUi({
  valueRenderers: [defineValueRenderer(strength, { control: StrengthControl, text: (value) => `${value} of 5` })],
});
```

- **All plugins then use it where such a value is set or written,** without knowing the type: the Explorer, Flows, Dashboards, History, and the configuration of an object. They use `ValueControl` and `valueText`, and nothing else is needed.
- **The control gets `ControlProperties` and the `valueType`,** and emits `update:modelValue` when the user is done, and not on the way, since the value is sent at once. `controlFor` calls it `own`.
- **The text has all that belongs to the value,** also its unit. Only a graph of numbers and its table have the numbers as they are, since they are beside averages.
- **Either can be left out.** It is then that of the type that it is based on, and so it is without the plugin, while it is disabled, and when the control or the text fails.
- **A value type of a plugin can have options,** such as `{ type: "audio.source@1", folder: "music/Jazz/" }`. The control gets them in `valueType`. An object uses it in its own definition when the choices depend on something in the object, and its type then does not describe that port. F1 does not check values against the options.
- **A value type that is based on another** has the look of that one, unless it has its own.
- **Of several looks for the same value type,** that of the plugin that owns the type is used, and then that of the plugin that was installed first.
- **It is only for the page.** A program elsewhere, such as an agent, gets the value itself.

**An object only has the name of such a type,** so the page follows all objects of the type `value-type@1`, and tells `standardTypeOf` and the others what is behind each name. Those are called outside components too, and each plugin has its own copy of them, so the page puts it in `globalThis` under `Symbol.for("f1:value-types@1")`. Before that, such a value was set as a text wherever only the name was known.

`rgb-color@1` stays in the framework, since a colour is a value like a number or a text and not only for lamps. With controls from plugins, it could be in a plugin too.

### Names of types

A group on a dashboard finds objects by type, such as all lamps, and its list of types comes from a table in the plugin. **A type that is not in the table cannot be chosen at all,** so an app with other types could not use it.

The definition of a type gets an optional name for one and for several, such as "Lamp" and "Lamps". Without them, the name is made from the ID, as the Explorer does today. The Core DB must accept that a type that is already saved gets a name, which changes nothing in what it means.

### Tags instead of rooms

**The framework has what is needed today.** Any object can have any tags, each with one or more values. They are indexed and found by queries like types, and administrators can add their own. `room` is such a tag, and nothing in the core knows it.

**The Explorer is generic too, but for one thing.** Its filters are made from whatever tags there are: those with few enough values, that do not lead to other objects. Only the line below a name knows `room`.

| Plugin | What knows `room` | Instead |
| --- | --- | --- |
| Explorer | The line below the name | The tag that the app names |
| History | One filter in two lists | A filter for each tag |
| Flows | Grouping in the palette, and finding a replacement when a flow is imported | Grouping by any tag. All tags count in the import |
| Dashboards | A filter, and headings for each room in a group | A filter for each tag, and headings by any tag |

- **The rule of the Explorer moves to the SDK,** so that all plugins offer the same tags.
- **The app gives the name of one tag, in `groupBy`.** There is no special tag, and objects are tagged as today:

  | App | `groupBy` | An object has | Shown below its name |
  | --- | --- | --- | --- |
  | Home 1 | `room` | `room: Kitchen`, `floor: Ground floor` | Kitchen |
  | An orchestrator | `project` | `project: Website`, `model: Opus` | Website |

  Lists are grouped by that tag at first, and the user can choose another. Without `groupBy`, the type is shown.
- **What is saved goes on working:** dashboards with a room, exported flows, and addresses of the history.

## Plugins that build on each other

So it is today. A plugin never imports another one, but only its small public SDK, which has names and types and no behaviour.

| Plugin | Is extended by | With what |
| --- | --- | --- |
| Admin | MCP | A part of its own in Admin |
| Explorer | Demo, which becomes the plugin template | How its objects look |
| Flows | The same | How its nodes look |
| Dashboards | History, Flows | How a saved view and a node look on a card |

They also borrow from each other: Flows, Dashboards and History show the properties of an object, which the Explorer offers, and the Explorer and Dashboards have a link that History offers.

**A plugin cannot add new blocks to flows.** It can decide how nodes look, and any object can be a node. New blocks come only from the flow plugin and from scripts.

**A replacement for Admin** has the same name, `admin`, and the app points to its folder instead. Links to `#/admin` then still work, and it should show the parts of other plugins through `@f1/admin-sdk`.

## The plugin template

The demo plugin shows everything that a plugin can have: objects, configuration, how they look in the Explorer and in flows, and tests. It becomes `plugins/plugin-template`, which one copies to make a new plugin, and which the [guide](../plugin-guide.md) follows.

- **It works as it is,** so that a copy can be tried at once.
- **It has nothing about homes.** Its made-up heat pump and doorbell use `climate@1` and other types for homes today, and become something neutral with types of its own.
- **It is not started in daily use,** as the demo is not today.

## Plugins that are found

### Where

| Folder | For |
| --- | --- |
| `plugins/`, and `plugins/` in the app | Those that come with the app |
| `plugins/` in the data folder | Those that somebody has added. They survive a new version of the app |

Each plugin is a folder with the file `f1-plugin.json`. The server looks when it starts, and when an administrator asks for it in Admin. Two with the same name is an error that Admin shows, and the one that comes with the app is used.

### The manifest

```json
{
  "name": "hue",
  "title": "Philips Hue",
  "description": "Lamps and switches from a Hue bridge",
  "version": "1.2.0",
  "icon": "icon.svg",
  "f1": 1,
  "apps": ["home"],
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
| `icon` | A picture in the folder of the plugin, which Admin shows. Optional |
| `f1` | The version of what F1 offers plugins, a whole number. F1 does not start a plugin that needs another one, and says so |
| `apps` | The names of the apps that it is made for. Left out for a generic plugin, which fits any app. F1 shows one that is for another app as not compatible, and does not start it |
| `server` | The program that F1 starts. Left out for a plugin with only UI |
| `ui` | The entry point of its UI. Left out for one without |
| `instances` | `one`, or `several` if it makes sense to have more |

- **It is data and not code,** so F1 can show a plugin without running anything of it.
- **It does not say that the plugin cannot be disabled.** Only the app decides that.
- **A plugin that is added from outside contains all that its server needs,** since nothing is installed for it. F1 compiles its UI, and provides Vue and the SDKs, which are those that the app depends on.
- **The finished UI of such a plugin is kept in the data folder,** since F1 cannot write in its image.
- **The icon is in the object as an address with the picture in it,** so a page can show it before anything of the plugin is served.
- **What was found and is not used is in the object `f1/plugins`,** with the reason when one cannot be used.

### States and events

A plugin is in one of these **states**:

| State | Meaning |
| --- | --- |
| Available | Its folder is there, and Admin shows its description. **None of its code has run,** and its UI is not compiled |
| Running | It is used: its server runs, and its UI is on the page |
| Failed | It should run, but its server has stopped. F1 tries again by itself, as today |
| Disabled | An administrator has stopped it for now, as today |
| Missing | It was used, but its folder is gone. What it has saved is kept |

An **event** takes it from one state to another:

| Event | From | To |
| --- | --- | --- |
| Its folder is found | | Available |
| It is added, by an administrator or because the app has approved it | Available | Running |
| It is disabled | Running, Failed | Disabled |
| It is enabled | Disabled | Running |
| Its server stops by itself | Running | Failed |
| Its server is connected again | Failed | Running |
| It is removed by an administrator | Running, Failed, Disabled | Available |
| Its folder disappears | Available | |
| Its folder disappears | Running, Failed, Disabled | Missing |
| Its folder is back | Missing | The state from before |

- **Removing** keeps what the plugin has saved, unless the administrator chooses otherwise. Then its objects, their configuration, their tags and their history are deleted. What the plugin only had while it ran is gone in both cases, and its name is free.
- **`f1/plugins` has the calls `find` and `add`,** and the object of each plugin has `remove`. They are for administrators. A call is answered when the decision is saved, and the objects tell what comes of it, since a UI can take seconds to compile and F1 does nothing else during a call.
- **One place decides what is used.** The names of the plugins that are used, and of those that have been removed, are saved. The approval of the app only adds to the first list, so an app that does not approve a plugin any more leaves it running where it is used.
- **Whatever happens leads to the same step,** in which how each plugin is becomes how it should be. A plugin whose description has changed, such as its version, is started again.
- **The plugin template and the plugins of a test are not remembered.** They are there only when F1 is started with them.
- **A plugin cannot have the name of a client** that F1 knows already.
- **A plugin that is not compatible,** with F1 or with the app, is Available and cannot be added. Admin says why.
- **A plugin can do whatever F1 can do on the computer.** Adding one is to trust whoever made it, and Admin says so.
- **A home that is updated** keeps the plugins that it has, and those that are disabled stay disabled.

### Finding plugins to download

Later. The app would name the addresses of one or more catalogues, each a list of manifests with where to download them. `apps` in the file says which of them fit. Admin puts a downloaded plugin in the folder above, and the rest is the same. One catalogue can be for the generic plugins, and one for each app.

## Several instances of a plugin

The objects of a plugin begin with its name, as in `hue/lamp-3`, and so do its types, as in `hue.lamp@1`. With several instances, the plugin and its instances are told apart. Admin offers it for a plugin that says `"instances": "several"`, and Home Assistant is the first one.

| | Belongs to | Example |
| --- | --- | --- |
| The description, the types and the UI | The plugin | `harness.worker@1` |
| The process, the objects, the configuration, and whether it is disabled or has failed | The instance | `harness-reviewer/…` |

- **The first instance has the name of the plugin,** so the IDs in the home of the owner stay as they are. Whoever adds another one names it. A name never changes, and is not that of another plugin or client.
- **An instance may define the types of its plugin.** The hub knows which plugin each instance is of, and the Core DB lets it decide about the types as the plugin itself does. They stay as long as one instance does.
- **The configuration needs nothing new,** since each instance has objects of its own.
- **The UI is loaded once,** for all instances, and is there as long as one of them is enabled. `instanceOf` on the object of an instance says which plugin it is of.
- **Adding an instance is the call `addInstance`** on the object of the plugin, and removing it is `remove` on its own. An instance that is removed is forgotten, while what it has saved is kept in the same way as for a plugin, and is there for another one with the same name.
- **The first instance can be removed too,** and the others go on.
- **For now, only an administrator can add one.** Later, a plugin can too, if an administrator has allowed that plugin to add instances of that other one.

### An orchestrator that needs a new agent

An orchestrator of AI agents starts and stops harnesses by itself, such as Claude Code with a certain model, folder and task. There are two ways to do it:

| | A factory | An instance for each |
| --- | --- | --- |
| What it is | One harness plugin with a call `create`. Each harness that it makes is an object of the plugin, such as `harness/reviewer-3` | F1 starts the plugin once more, such as `harness-reviewer-3` |
| Who can do it | Any client that may use the call, such as the orchestrator or a button | An administrator, or a plugin that has been allowed to |
| Configuration | Arguments of the call. An administrator can change it afterwards | On the objects of the instance |
| If one crashes | The harness is a program of its own that the plugin starts, so the others go on. If the plugin itself crashes, it has to find them again | Only that one is gone, and F1 starts it again |
| Fits | Many that come and go | A few that stay for long, such as two Home Assistants |
| What F1 needs | Nothing. It works today, as a flow is made by the plugin for flows | What is described above |

**Decided: the factory for the orchestrator, and instances for what an administrator sets up.** Agents in an orchestrator come and go with the tasks, and would otherwise fill the list of plugins in Admin. A plugin for each type of harness, such as one for Claude Code and one for another, still gives a choice. That a plugin may add instances of another can wait until something needs it, since the call is made for it.

## Words

The [glossary](../../GLOSSARY.md) is that of the framework, and cannot reserve words that apps need. Each app gets a glossary of its own for what only it has. "Agent" was one of those: in Home 1 it meant a program that uses the home through MCP, and in an orchestrator something that F1 itself starts. The plugin for the former is therefore called MCP, as the owner decided 2026-12-29. Since the agents of the orchestrator became generic, 2027-01-02, "agent" means those everywhere, and a program that uses the home through MCP is an "external agent".

**A plugin can get another name.** The app says so in `renamedPlugins`, such as `{ agents: "mcp" }`. When F1 starts, everything that is saved for the old name is given the new one: objects, types, configuration, tags, history, and what mentions them. A script that names an object in its code is not changed.

## Several repos later

The borders above are what makes it possible. It is worth it when a second app is really used and the framework no longer changes together with the apps.

A workspace in VS Code can show folders from several repos in one window, so that everything can be searched and edited together. It does not make the packages find each other. Bun does that inside one repo today, and across repos it needs something else, such as published packages, or links between folders during development. That is to be [investigated](../../plan/questions.md#to-investigate) before the repo is divided.

## What does not change

- The protocol and everything that is saved in the home of the owner.
- `bun start`, the container and the way that F1 is updated, seen from the outside. The version that runs prepares the new one by the paths of its files, and so does the image, so `prepare.ts`, `start.ts` and `main.ts` must be found at their old paths for one version.
