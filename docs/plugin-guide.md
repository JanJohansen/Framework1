# Guide for plugin developers

How to make a plugin for F1, from an empty folder to one that is installed and tested, and the rules that every plugin follows. It is for people and AI assistants alike. The owner asked for it 2026-12-26.

The guide says what to do, and the design documents say how F1 works. It is followed when a plugin is made or changed. **When a plugin shows that something here is missing or wrong, the guide is corrected in the same piece of work.**

The [TeamSpeak plugin](../apps/home/plugins/teamspeak/) is a small example of a plugin that connects to something outside F1, and the [plugin template](../plugins/plugin-template/) has everything that a plugin can have, also UI. A new plugin [begins with a copy of it](#begin-with-the-plugin-template).

## Before the code

1. **Look at what there is outside.** Read the documentation, and then try it by only reading. What was found goes in `docs/research/`, without addresses, names of people or passwords.
2. **Agree with the owner on the objects:** what becomes an object, which ports it has, what they are called, what is recorded, and what the plugin may change.
3. **Write a design** in `docs/design/<plugin>.md`, and a spec with tickets in `plan/`, as in [how we work](how-we-work.md).

## Begin with the plugin template

The [plugin template](../plugins/plugin-template/) works as it is, so a copy can be tried at once.

1. **Choose a name** of small letters, digits and `-`, such as `my-plugin`. It never changes, since the IDs of the objects and the types begin with it.
2. **Copy the folder** `plugins/plugin-template` to `plugins/my-plugin`, without `node_modules`.
3. **Replace `plugin-template` with the name** in all files of the copy.
4. **Change the title and the description** in `f1-plugin.json`, and [install it](#the-package). Then start F1. Its made-up tank and bell are then in the Explorer.
5. **Replace the made-up objects with your own,** one at a time, and remove what the plugin does not need: `src/ui`, or `src/plugin-server`, with its line in `exports`.

`bun start --template` starts F1 with the template itself.

## The package

```
apps/home/plugins/teamspeak/
  f1-plugin.json     What F1 knows about the plugin before any of its code has run
  icon.svg
  package.json
  src/
    plugin-server/   A program of its own that owns objects. main.ts is what F1 starts
    ui/              Vue components. index.ts is the entry point
    types/           What both of them use
  test/
```

A plugin has a plugin server, UI or both, and leaves out the folders that it does not need.

1. **`package.json`** has the name `@f1/<plugin>` and the entry points in `exports`: `./plugin-server` for `main.ts` and `./ui` for `index.ts`. Leave out the one that the plugin does not have.
2. **It depends only on SDKs:** `@f1/sdk`, and the SDK of another plugin when it puts something in the UI of that one: `@f1/explorer-sdk`, `@f1/flow-sdk`, `@f1/dashboard-sdk`, `@f1/history-sdk`, `@f1/audio-sdk`, `@f1/speech-sdk`, `@f1/model-providers-sdk`, `@f1/orchestrator-sdk` or `@f1/admin-sdk`. A plugin of an app can also depend on the SDK of that app, such as `@home/sdk`. Never on the core or on another plugin. `@f1/test-hub` is a development dependency. A dependency from outside needs a yes from the owner.
3. **[`f1-plugin.json`](#the-manifest)** is how F1 finds it.
4. **Install it** with its name in `approvedPlugins` of `apps/home/src/app.ts`, if it is to run without anybody adding it, and run `bun install`. Nothing else in F1 knows its name. A plugin that is only for one app is in the `plugins` folder of that app, and its package begins with the name of the app, such as `@home/teamspeak`.

### The manifest

```json
{
  "name": "teamspeak",
  "title": "TeamSpeak",
  "description": "A TeamSpeak 3 server, its channels, and who is there",
  "version": "1.0.0",
  "icon": "icon.svg",
  "f1": 1,
  "apps": ["home"],
  "server": "src/plugin-server/main.ts"
}
```

| Field | Meaning |
| --- | --- |
| `name` | Small letters, digits and `-`. The same as the folder. It never changes |
| `title` | Display name |
| `description` | What it does, in a sentence. Optional |
| `version` | That of the plugin, as a text |
| `icon` | An SVG, PNG or WebP file in the folder, of 50 kB at most. It is shown in any theme, so it has a background of its own. Optional |
| `f1` | The version of what F1 offers plugins, which is 1. F1 does not start a plugin that needs another one |
| `apps` | The names of the apps that it is made for, such as `home`. Leave it out for a generic plugin |
| `server` | The program that F1 starts. Leave it out for a plugin with only UI |
| `ui` | The entry point of its UI. Leave it out for one without |
| `instances` | `"several"` if it makes sense to have more than one of it, such as for two servers. Otherwise it is left out |

**A plugin with several instances** runs once for each, with another name each time, such as `hue` and `hue-garage`:

- **Its own name is `f1.name`,** and is never written in the code where it makes an ID, such as in a tag. Objects that it announces get the right one by themselves.
- **Its types are the same for all,** and begin with the name of the plugin: `hue.lamp@1`.
- **Its UI is on the page once,** also for all of them. It finds objects by their type and not by their ID.
- **What it needs to connect is on an object of its own,** as for [other configuration](#configuration), so each instance has another.

A mistake in the file is told in words in Admin, and the other plugins are not disturbed.

### A plugin that is not in this repo

It is put in `plugins` in the data folder of the app, which is `data/plugins` here and `/data/plugins` in the container. An administrator then chooses **Scan again** under Plugins in Admin, and adds it. Nothing has to be restarted.

- **Its server is one file with all that it needs,** made with `bun build src/plugin-server/main.ts --target bun --outfile server.js`, since F1 installs nothing for it.
- **Its UI is source code,** which F1 compiles. It gets Vue, `@f1/sdk` and the SDKs that are among the dependencies of the app. A type from one of these cannot be used in `defineProps`, since the Vue compiler looks for it only in the folder of the plugin.
- **A new version has another `version`** in its manifest. F1 starts the plugin again with it when somebody looks again, and otherwise the next time that F1 is started.

## Objects

- **An object is a thing that somebody would look for,** such as a lamp, a server or a channel. What comes and goes all the time is a value of another object. A thing with many values is one object with many ports.
- **The ID is what the thing keeps for ever,** such as its ID in the other system, and not its name. F1 puts the name of the plugin before it. It has no dot, colon or slash that was not put there on purpose. See [IDs](design/core-db.md#ids).
- **The name is what people call the thing,** and is patched when it changes.
- **A type of the plugin begins with its name:** `teamspeak.channel@1`. Use a [shared type](architecture.md#shared-types) when one fits, since others then know the object. Use both when a type of your own adds something. A type that several plugins of an app are to share goes in the SDK of the app, such as `@home/sdk`, and never in `@f1/sdk`, which only has types that F1 itself gives a meaning.
- **A type whose objects only your plugin needs,** such as the one with its calls, has `isSystem: true`. Lists then leave them out until the user [asks for them](design/core-db.md#system-objects).
- **A type says what people call it,** with `names: { one: "Lamp", several: "Lamps" }`. Filters, groups and the Explorer show it. Without it, they make a name from the ID. Names and descriptions can be improved at any time, without a new version of the type. A page gets them with `typeNamesFrom(f1)`, and never writes the ID of a type where people read it.
- **A tag is for finding or linking,** such as `room`. The ID of another object in a tag, such as `part-of`, becomes a link both ways in the Explorer. A plugin that lists objects offers whatever tags there are, with `tagFilters` of [the SDK](design/framework-sdk.md#tags), and knows no tag by name.
- **An object that is gone is removed.** One that cannot be reached for a while stays.

## Files of its own

What a plugin saves is normally a [persistent object](design/core-db.md#what-is-held-and-saved), which F1 keeps, shows and has in its backups. Use a file only for what does not fit there, such as thousands of long texts.

- **F1 gives each plugin a folder,** and its path is in the environment variable `F1_FILES_FOLDER`. It is there when the plugin starts, and each instance has another. Write nowhere else.
- **It is not in the backup,** except for what is in the folder `backed-up` in it. Put only what nobody can make again there, since [every backup has all of it](design/backup.md#files-of-plugins), and write a file under a temporary name elsewhere before you move it there. Say in the design of the plugin what is lost without the rest.
- **Remove what is old,** with a setting for how long it is kept. Nobody else does.

See `log.ts` of the plugin `orchestrator`, which has a SQLite file there.

## Programs of its own

A plugin can start other programs, such as one in Python. See `python-server.ts` and `python/server.py` of Speech.

- **Talk to it through its standard input and output,** so that no port is open. It ends when its input does, and nothing is left when the plugin ends in whatever way.
- **Give its libraries another input and output,** since they write what they like, and since a library that looks at the input while a thread reads from it hangs on Windows.
- **Write only errors to `stderr`,** since the log marks each line there as one. Libraries also write progress there, so write what comes from them with `console.log`, and what has failed with `console.error`.
- **It is not given the secrets of F1:** leave out the environment variables that begin with `F1_`.
- **What is downloaded has a fixed version and a checksum,** and only an administrator starts it, after having seen the size and the licence.

## Ports

- **Every type has a `description`,** also a value type: in one or two short sentences, what it does and how it is used. The Explorer shows it at the top of each object of the type that has no description of its own.
- **Every port has a `name` and a `description`.** The name is one or two words, and is what the thing itself calls it. The description is a short sentence, which is shown as help.
- **Choose the port type by what it is.** Something that has a value right now is a [state](architecture.md#ports), something that happens is an event, and something that others can ask for is an input or a call.
- **Units are metric.** Convert what the other system has in others. Times and dates on a page are written with [the functions of the SDK](design/main-frame.md#times-dates-and-units).
- **Say as much as is known of the value:** the unit, the limits and the choices. A list is `list@1` with `items`.
- **An output is how it is, and an input is what was asked for.** The output changes only when the thing says so, never because somebody asked.
- **What is not known has no value.** Remove it with `{ value: null }` instead of a guess, a 0 or an old value.
- **A setting that is seldom changed** has `group: "setting"`. What says how well something can be reached, such as its signal strength, has `group: "connection"`.
- **Suggest `recording: true` only for what somebody would want to look back at,** and agree on it with the owner. Names of people are not recorded unless the owner chooses it. An administrator can choose any other output later. How long it is kept follows from the value type. See [choosing what is recorded](design/core-db.md#choosing-what-is-recorded).
- **Patch only what has changed.** A patch changes only what is in it, also inside a value that is an object. A property that the value is not to have any more must therefore be `null`. A list is replaced as a whole.

## Who may do what

The [role](design/access-control.md) of a client says how much it may do with each object. A plugin knows no roles, and only says what each call needs.

- **Give a call an `accessLevel` when Use is not enough:** `change` for what makes, changes or removes something that others rely on, and `administer` for what decides what others may do. Without one, every guest can make the call on a dashboard.
- **Inputs need Use, and configuration, user tags and recording need Change.** Nothing is said for them.
- **A type of its own for what is sensitive** lets an administrator make a rule for it, such as one that keeps guests from reading it.
- **A page asks `useAccess`** of [the SDK](design/framework-sdk.md#what-the-browser-may-do) about the object, and never whether the browser is an administrator.

## Notifications

- **Show a notification only when somebody can do something about it,** with [`notificationsFrom`](design/framework-sdk.md#notifications). Announce the source when the plugin starts, so that an administrator finds it before there is a notification.
- **Give a key when something goes on,** and end it when it is over. Then it goes away by itself, and is shown once.
- **Choose the severity, `level`, by what it asks for:** information needs nothing, a warning should be looked at, and an alarm must be seen by somebody. What is only for those who run F1 goes to `role:administrator`, and what is for those who make flows to `role:developer`, which administrators also get.
- **A value that somebody might want a notification about** is only an output with a good name and unit. A [script](design/notifications.md#scripts-that-find-objects) can then find it, so the plugin does not have to decide what is too low.

## When something is wrong

- **Set the output `error` of the object that it is about,** such as a lamp that refuses a value, and of `f1.plugin` when it is about the plugin as a whole. Every object has it, and no type mentions it. The Explorer, flows, agents and scripts find it as any other output, and a user can link it to a notification.
- **It is a list with one text for each thing that is wrong now.** Set an empty list when it is over. What is over belongs in the log.
- **Write each text for the user:** which part it is about, what is wrong, and what can be done.
- **Do not make an output of your own for it.** An output such as `isConnected` is for a state that somebody uses, and not for a text about an error.

## A connection to something outside

- **One module sends everything,** and it has a fixed list of what may be sent. A login or a token can often do far more than the plugin should.
- **Settings are [configuration](architecture.md#configuration-of-a-plugin)** of an object with the type `pluginConfiguration`, so that they are set in Admin and are in the backups. A plugin does not read `.env`. A password or a token has `secret: true`, and is never in an error, a log, a test or the design. `onConfig` gives the settings at the start and each time they change, and the plugin then ends its connection and makes a new one. See `settings.ts` of the TeamSpeak plugin.
- **The program goes on when a setting is missing,** since F1 would otherwise start it again and again. It says which one in the output `error` of its own object, `f1.plugin`.
- **It tries again by itself** after 1, 2 and 4 seconds and so on, up to a minute. Each attempt and each question has a limit in time, so that something that has gone silent is discovered.
- **It does not try again with a wrong login,** since many systems shut out an address that does.
- **While there is no contact,** the objects stay, and `f1.plugin` says why. A value that would mislead is removed, such as who is on a server. One that is still the best that is known can stay, such as a temperature, and then the output `error` of the object says that there is no contact.
- **What happened while there was no contact is not told as if it happened now.** If the other system knows when it was, send it with `emitAt`. Otherwise, leave it out.
- **If the other system has a history of its own,** give it to F1 with [`onHistory`](design/framework-sdk.md#telling-what-was-before). F1 then also has the time before the plugin was installed and when F1 was not running. Take a little at a time, so that the other system is not held up, and make the values with the same code as the live ones.
- **It asks no more often than the other system allows,** and listens instead of asking when that is possible.
- **The program ends only when F1 has closed the connection for good,** and then says why. See `main.ts` of the TeamSpeak plugin.

## AI models

A plugin that asks an AI model something has no address or key of its own. It uses `followModelAccess` of `@f1/model-providers-sdk/connection`, which gives it the address and a temporary key of a [local proxy](design/model-providers.md#the-proxy) with the interface of OpenAI. Call `listModels` for what there is, and `modelsToTry` for which to use. Its role needs Change on `model-providers.proxy`. Tests use `announceMadeUpProxy` and `startMadeUpModel` of `@f1/model-providers-sdk/testing`.

## UI

Every object has a page in the Explorer, a node in a flow and a card on a dashboard without any UI of its own. Make some only when it is better than that.

- **A view, a tool or a status** in the frame is exported from `src/ui/index.ts`. See [the UI of a plugin](design/framework-sdk.md#the-ui-of-a-plugin).
- **The look of an object** in the Explorer replaces [a whole tab](design/object-ui.md), and [the look of a node](design/node-ui.md) replaces what is in the node. A card on a dashboard uses [the look of the node](design/dashboards.md#the-slots-of-a-card-and-of-a-node), so try it there too. Make [a look for cards](design/dashboards.md#a-look-for-a-type) only when it must be different.
  - A dashboard and a flow make what is on them [larger or smaller as a whole](design/dashboard-aspect-ratios.md#scaling). When you calculate with where the mouse is, divide by how much: the width of `getBoundingClientRect()` over the `offsetWidth` of the element.
- **Who has the page of a plugin** is decided by the [role](design/access-control.md#a-role-is-an-object), and not by the plugin: it needs Use on `plugin/<name>`. An app gives guests the pages that they are to have in `access`. Ask `useCanOpenView(plugin)` before you show a button that [leads to another view](design/main-frame.md#four-templates).
- **What only an administrator decides,** and is more than settings, is a part of Admin: fill `AdminPartTemplate` from `@f1/admin-sdk`, as the plugin for [agents](design/mcp.md#on-the-page) does.
- **An object that is made for flows,** such as a voice that speaks, is [an entry among the blocks](design/node-ui.md#blocks-from-other-plugins) in the flow editor, with `NewNodeTemplate` from `@f1/flow-sdk`. One that exists anyway, such as a lamp, is found among the objects without it.
- **Describe the ports that matter most first.** A card shows the first three from the start.
- **A value that the usual controls do not suit,** such as a strength from 1 to 5, gets a value type with `defineValueType`, and [a control and a text](design/framework-and-apps.md#controls-for-value-types) with `defineValueRenderer`. Base it on the standard type that comes nearest, since that one's control is used without your plugin. The template has `strength` as the example.
- **A list that can be filtered uses `FilterChips`** from `@f1/sdk/vue`, so that [filters](design/look.md#filters) are the same everywhere. Give the tag that the app groups by first, and then the type.
- **What makes something new is a filled button** with the icon `add` and what it makes, with the class `with-icon`.
- **Something that users organise in folders,** such as flows, saved views or dashboards, uses the tree of the SDK: `treeCalls` and `keepTree` in the plugin server, and `TreeControl` from `@f1/sdk/vue` on the page. See [a tree of folders](design/framework-sdk.md#a-tree-of-folders).
- **Something that is drawn as nodes with lines,** such as a flow or a team, uses `DrawingArea` and `useDrawingView` from `@f1/sdk/vue`. See the [drawing area](design/drawing-area.md).
- **Use the [common look](design/main-frame.md#common-look):** the controls of `@f1/sdk/vue`, and the variables, never a fixed colour or size, so that every [theme](design/look.md#themes) fits. The styles are `scoped`.
  - **Sizes are from [the scales](design/look.md#the-scales):** `font-size: var(--f1-text-small)`, `gap: calc(var(--f1-step) * 2)`, `border-radius: var(--f1-radius)`. `tools/test/look.test.ts` finds others in this repo.
  - **Use [the components](design/look.md#components)** `Icon`, `IconButton`, `SeveritySign`, `ProblemText`, `ProgressText`, `VideoPicture` and `FittingText` instead of your own drawings. Your scoped styles do not reach inside them, so put one in a `<span>` of your own and set its `color` and `font-size` there.
  - **What fails is seen at once:** `ProblemText`, or a `<p role="alert">` for one line. Of an object that is offline, say that it does not answer.
  - **What can take longer than 1 second has a progress indicator:** [`ProgressText`](design/look.md#progress), from when it begins until it has a result or has failed.
  - **The parts of a view are a `TabsControl`** in the slot `toolbar`. One of several that is chosen is a button with `aria-pressed`.
  - **Making a theme** for an app is described in [the look](design/look.md#making-a-theme).
- **What is seen is in the [address](design/main-frame.md#the-address-shows-the-same-view),** so that it can be copied and followed later.
- **What is edited and not saved is told to the page** with [`tellEditing`](design/framework-sdk.md#the-ui-of-a-plugin). It otherwise loads itself again when F1 has a new version, and the user loses it.
- **A part that other plugins can use** on their pages, such as a button that leads to yours, is a template in an SDK of your own, in `sdk` in the folder of the plugin, and `offerTemplate` in `src/ui/index.ts`. The others ask with `useIsOffered` whether it is there. See `@f1/history-sdk` and `@f1/speech-sdk`.
- **Audio in a page goes through `@f1/audio-sdk`:** `openMicrophone` records, `playSound` plays with a [priority](design/talking.md#audio-output-devices-and-groups), and `PushToTalkButton` is the button for it. Do not make an `AudioContext` of your own, since an alarm could not mute it.
- **Video is an output with the port type `stream` and the value type `video@1`,** in [one of two formats](design/video.md#what-is-in-a-video-stream): `{ video: "mjpeg" }`, where each piece is a whole JPEG, or `{ video: "fmp4" }`. Send it in `onStreamOutput`, and let the source rest when nobody receives any more, with `stream.onClosed`.
- **A page announces an object only in one tab,** since all tabs of a browser are the same client, and F1 closes the connection of the one that did it before. Wait for `owningTab` of `@f1/sdk/vue` first, which all plugins share, as `browser-camera.ts` of Video does.
- **The Explorer, the flow editor and the dashboards know no plugin.** What is special about yours stays in yours.

## Tools for AI agents

An [agent](design/mcp.md) can already find and read the objects of every plugin, so most plugins do nothing here. Give agents tools when they are to **make** something that belongs to the plugin, as dashboards and flows do.

```ts
f1.announce("mcp-tools", {
  type: [mcpTools, mcpToolsType],
  name: "Dashboards for AI agents",
  outputs: { tools: { value: [{ call: "guide", name: "read_dashboard_guide", level: "look" }, { call: "save", name: "save_dashboard", level: "make" }] } },
  onCall: { guide: () => ({ text: dashboardGuide }), save: async (given) => ({ text: "It is saved as …", changed: { name, link: "#/dashboard/board-3" } }) },
});
```

- **External agents and those of F1 itself get the same tools.** An external agent has them according to its level, and an agent of the orchestrator when its [definition](design/talking.md#tools) lists them.
- **Each tool is a call of one object,** which has the shared type `mcpTools`. The output `tools` says which calls are tools, what agents call them, and the least [level](design/mcp.md#access) that an agent needs. `mcpToolsType` is a type of your own that describes the calls. Their descriptions, and those of the arguments, are all that an agent knows, so say when to use the tool and what it needs.
- **The names begin with a word that says what is done,** such as `save_dashboard`, and are like no tool of another plugin.
- **Few tools that each do a whole task** are better than one for each call. Three were enough for dashboards: a guide, one that reads and one that saves.
- **The guide is a tool too.** It says how to work, step by step, and has examples that a test sends to the tool, so that they cannot become wrong.
- **Say all that is wrong at once,** with what would be right, such as the names of the outputs that there are. An agent otherwise tries again for each mistake.
- **Take a version,** as `basedOn`, so that an agent does not overwrite what somebody has changed meanwhile. What is seen or used at once must also be possible to take back.
- **An argument of the type `json@1` must be an object.** Use `list@1` for a list, since an agent is then told so.
- **A tool that does something in the home has the level `control`,** and one that lets something run by itself has `run`. It returns `did`, with a name, a link and a few words, which is listed with the time, in Admin or on the page of the agent. Most plugins need none, since agents already have `set_input` and `call` for every object.
- **Such a tool asks `refusedObjects` of `f1/roles` first,** with the client of the agent and the IDs of all that it would change, and refuses when something is found. `requireUse` in the plugin Flow is an example. The agent may then not use [everything that links lead to](design/mcp.md#what-is-protected).
- **Nothing is removed by a tool.** The user does that on the page.

## Tests

- **The other system is made up,** in `test/fake-<system>.ts`. It answers as the real one was seen to do, and remembers what it was asked. **No test contacts anything real.**
- **The plugin runs against the real hub,** from `@f1/test-hub`, and the test looks at the objects as a browser would. See [the test hub](design/framework-sdk.md#test-hub).
- **At least these are tested:** the objects and their values, what follows when something changes, that only what is on the list is sent, a lost connection that comes back, a silent one, a wrong login without the secret in the text, a missing setting, and `main.ts` as a program.
- **Times are given to the plugin,** so that a test does not have to wait for a minute, and decides itself when one has passed, with `holdTimers` of `@f1/test-hub`. A test never depends on how fast the computer is. The rules are in [AGENTS.md](../AGENTS.md#test-first).
- **The home for browser tests must not reach anything real either.** It saves made-up settings for the plugins before F1 starts. A plugin that listens on a port of its own is left out unless a test asks for it, since several homes run at the same time. See `apps/home/browser-test/home.ts`, which builds on `startTestApp` of `@f1/browser-test`, as the tests of any app do. While you write a test, `F1_TEST_WAIT=15000` makes it give up after 15 seconds instead of two minutes.

## When it is finished

- [ ] It has been tried on the real system, first by only reading
- [ ] The objects have been looked at in the Explorer and in a flow, on a picture or in the browser
- [ ] `bun run verify` passes, and each browser test that uses the plugin names it in its first line, such as `// @plugins explorer, flow`
- [ ] The design says what the plugin does, and the names of its settings
- [ ] No address, name of a person or secret is in the repo
- [ ] This guide has been corrected where the work showed that it was wrong
