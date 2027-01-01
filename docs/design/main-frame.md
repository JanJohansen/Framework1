# Main frame design

The owner has decided the [layout and the look](#decided-by-the-owner) with the help of a [prototype](#what-the-prototype-showed), in which version D is the one to build. The owner has also approved the names of the templates and slots, with the [spec](../../plan/5.1-main-frame-and-admin/spec.md).

The main frame is what is always on the page, whichever plugin is shown. Plugins place their UI in it, so that everything looks like one program. Terms are defined in the [glossary](../../GLOSSARY.md).

```
+----------+-----------------------------------------------------------------+
|   F1     | [<] Lamps                          (toolbar)   [>]    (?) (o)   |
+----------+----------------+--------------------------------+---------------+
| Explorer | Rooms          |                                | Reading lamp  |
| Lamps    |                |                                |               |
| Flows    |  All rooms     |                                |  On      [x]  |
|          |  Living room   |   The content of the view      |  Brightness   |
|          |  Kitchen       |                                |  ----o-----   |
|          |                |                                |               |
| Admin  2 |                |                                |               |
|    <<    |                |                                |               |
+----------+----------------+--------------------------------+---------------+
| * Connected   Home Assistant: 812 W   4 lamps on               All rooms   |
+----------------------------------------------------------------------------+
```

The top bar has the logo, the title and toolbar of the open view, and the icons that plugins always show there, such as a search. Below it are the navigation column, the left panel, the content and the right panel. The footer shows the connection, what plugins always show, and what the open view shows. `<<` hides the names in the navigation, so that only the icons are left.

## Decided by the owner

2026-12-23:

- **The frame belongs to F1** and is not a plugin. It works even if every plugin fails.
- **A navigation column** on the far left selects the view of a plugin, or the admin page, as in VS Code. A plugin gives its icon and title.
- **A left and a right panel**, which a view fills when it needs them. The user can resize and collapse them. The button for each is on its edge, or at that edge of the page when it is hidden, so that the title and the tabs never move. The right one is beside the scroll bar of the content. On a narrow screen, both are in the top bar. The owner asked for it, 2026-12-31 and 2027-01-01.
- **What a panel shows is up to the view.** The right panel is not always the property editor.
- **A footer** shows the connection and the status of different things. At its right is the bell of the [notifications](notifications.md#on-the-page), whose popups are in a corner of the page. Both belong to the frame, so they work also when a plugin fails. On a phone, the footer is only there while something is wrong, and the bell is in the top bar.
- **The frame is a template with named slots**, which plugins fill, like the [nodes in a flow](../architecture.md#when-one-plugin-builds-on-another).
- **F1 provides a small set of its own components and a common look**, as a part of the SDK. A plugin is free to make a UI that looks entirely different.
- **The UI of a plugin is trusted.** It has the same rights as the browser it runs in, so in the browser of an administrator it could approve a client. Accepted for now. It must be reconsidered before plugins from strangers are installed.
- **The top bar and the navigation have the names and the title as in version B, and the panels are flat**, not cards. A button hides the names in the navigation, to make it narrower.
- **The colours are dark.** The top bar, the navigation and the footer are one connected area without lines between them. The view lies in it with rounded corners on the left. The panels and the content have the same colour, which is the darkest, with a thin line between them.
- **There is no light look,** as the owner decided 2026-12-30. Everyone begins with the first [theme](look.md#themes) of the app, and can choose another at the right end of the top bar.
- **A place in the top bar that is always there**, whichever view is open. Each plugin that uses it shows an icon. For the Explorer it is a search.
- **Clients and plugins can be disabled**, with a switch in the admin plugin like the one for administrators. It says "Enabled" and is on from the start, as the owner decided 2026-12-26.
- **Each plugin in Admin has its health beside the switch:** a green dot when its output `error` is empty, a red triangle and a red row when it is not, and a line when it is disabled. The text of the error is below its name, and in the footer of every page. The owner asked for it, 2026-12-26 and 2026-12-30.
- **A button at the far right of the top bar hides the menus of the browser,** so that F1 fills the whole screen, and brings them back. The owner asked for it, 2026-12-27. It has nothing to do with the [full screen of a dashboard](dashboards.md#full-screen), which hides the menus of F1, and both can be used at once. The browser ends it when the page is loaded again, and only allows it when somebody presses something, so F1 cannot bring it back by itself. It is not there in a browser that cannot do it, such as on an iPhone.
- **The navigation is in alphabetical order**, with Admin and the Explorer at the bottom. A new browser opens the first entry, and the Explorer would otherwise come before the lamps. The user can change the order later, when there are enough plugins to need it.
- **Each browser remembers** the last view and the size of the panels for each view. What is selected is a part of the web address, so that a link can open a certain lamp. An address that leads to a plugin that is not installed is replaced by the last view.
- **Revoking an approval** disconnects the client at once and forgets it. It has to ask again like a new one. An installed plugin cannot be revoked.
- **An administrator can make another client an administrator**, when approving it or later, and can take it away again. The last administrator cannot be removed from the page. The administrator code remains the way back in.

### The address shows the same view

The owner decided 2026-12-26, as a rule for all of F1: as far as possible and practical, the address that the browser shows leads to the same view when it is copied and followed later.

- **In the address** is what decides what one looks at: what is open, what is selected in it, which tab, and which part of a drawing.
- **Not in it** is what belongs to the browser or the person, such as the colours and the width of the panels, and what is not finished, such as a text that is being written.
- **What is as usual is left out,** so that an address is short until there is something to say. It can be read by a person, such as `#/flow/kitchen:selected=n1:tab=about`.
- **A step for the back button is going somewhere,** such as opening another object or following a link. Changing how one sees the same thing, such as a tab or the zoom, changes the address without a step.
- **What cannot be understood in an address is ignored,** and the rest of it works.

### Times, dates and units

The owner decided it for all of F1, 2026-12-26. It does not depend on the language of the browser, and is no setting.

- **A moment is the year, the month and the day, and then the time in the 24-hour system,** such as `2026-12-26 14:05:09`. A period has its day once when both ends are on it: `2026-12-26 14:05 – 15:05`. The marks below a graph are shorter: the time, `12-26` at midnight, and the year at new year.
- **`@f1/sdk` has the functions for it:** `momentText`, `dayText`, `clockText`, `periodText` and `tickText`, and `clockFrom` for a time that somebody writes. `valueText` writes any value as its type says, such as "21.5 °C" or the name of a choice.
- **A time is written in a text field,** since the browser's own field for it has AM and PM when its language does. `8:05` and `0805` are understood too.
- **Units are metric.** F1 shows the unit that the owner of an object gives, so it is the plugin that must give a metric one.

### The header about a full disk

While the [disk is full](core-db.md#when-the-disk-is-full), a red header is above everything, for every user, as the owner decided 2027-01-01. It belongs to the page loader, so it is there in full screen and above the main frame of any app. It cannot be closed. A main frame therefore fills the height that it is given, and not that of the window.

## Disabling and revoking

Agreed with the owner, 2026-12-23, and changed 2026-12-27: an approval is revoked in one step after a question. It had to be disabled first before that, and the owner did not find how. The page says "Remove".

- **The list says when each client was last connected,** what it calls itself, and its address on the network.
- **Several can be removed together.** Those that are not connected are listed with the ones that were used longest ago first. The browsers are grouped by address, so that old ones on the same computer can be chosen with one click. An address can go to another computer over time, so the name and the time are there too.
- **One's own browser and the last administrator** have no button for it.

| | Disable | Revoke |
| --- | --- | --- |
| Can be undone | Yes, with one click | No, the client must ask again |
| An approved client | Is disconnected and keeps its approval. When it connects again, it waits as a new client does, and is let in at once when it is enabled | Is disconnected and forgotten |
| A plugin | Its process is stopped and not started again, also after a restart of F1. Its views and status disappear from the page | Not possible, since installing it is its approval |
| The objects | Are offline, and removed after five minutes unless they are persistent | Are removed at once |
| What users have configured | Is kept | Is kept |

The last enabled administrator and the admin plugin cannot be disabled from the page, so that nobody locks themselves out. The waiting screen must say that the client is disabled, and not ask for an approval.

## Four templates

A plugin fills up to four templates. It can leave out any of them, so a plugin without a view can still show something in the footer.

| Template | Slots | Shown |
| --- | --- | --- |
| `f1.navigation@1` | `icon`, `badge` | Always |
| `f1.view@1` | `left`, `toolbar`, the content, `right`, `footer` | While the view is open |
| `f1.status@1` | The content | Always, in the footer. On a phone only while something is wrong, which it says with `is-problem` |
| `f1.tool@1` | `icon`, and the content of a small window | The icon always, in the top bar. The window when the icon is selected |

```vue
<ViewTemplate title="Lamps" left-title="Rooms" :right-title="selected?.name">
  <template #left>...</template>
  <template #toolbar><button>Turn all off</button></template>
  <LampList />
  <template v-if="selected" #right>...</template>
</ViewTemplate>
```

- **The navigation is a template of its own**, because the entry must be there while the view is closed. The badge can then show how many clients wait for approval.
- **A panel exists while its slot is filled.** A view without panels has no buttons for them either.
- **A view can open a panel itself**, with `v-model:right-open`. Selecting a lamp then shows it, also if the user has collapsed the panel.
- **The button of a hidden panel lights up** for a few seconds when the panel has got something else to show. The view says what it shows with `right-shows` or `left-shows`, such as the ID of what is selected. Nothing lights up when that becomes `undefined`. The owner asked for it, 2027-01-01.
- **The status and tools are sorted by the title of the plugin**, as the navigation is. The window of a tool is closed by its content with `close`, with Escape, or by a click outside it, and its content exists only while it is open.
- **A plugin can be only for administrators,** with `isForAdministrators: true` in `definePluginUi`, as the Explorer is. Its view, tool and status are then left out for everybody else, and its address says why. What it fills and offers in other plugins is still there. This makes the page simpler and protects nothing: F1 itself decides what a client may do. A button that leads to a view is shown only when `useCanOpenView(plugin)` says that the user has it.
- **`edge-to-edge`** removes the space around the content, for a view such as the flow editor.
- **`full-screen`** shows only the content of the view, without the top bar, the navigation, the panels and the footer. The view then has its own way back, and says itself when there is no connection. [Dashboards](dashboards.md#full-screen) use it.
- **On a phone**, the navigation is at the bottom, a panel covers the view, and the toolbar has a line of its own. Panels are closed there when a view is opened, and opening one closes the other. Both buttons for the panels are then in the top bar. The app has only its icon there, and a long title is cut off, so that the buttons stay on one line with them.
- **The edge of a panel** is dragged, or moved with the arrow keys. A double click gives the usual size, and Enter collapses the panel.
- **The browser remembers** the size of each panel for each view, and whether it is open. When the view decides that itself, only the size is remembered.

## Another main frame

The **page loader** is the program that starts in the browser. It comes with F1 and is the same for all [apps](framework-and-apps.md#replacing-the-main-frame). It connects, handles the approval of the browser, loads the UI of the plugins, gives them their controls, keeps the web address, and loads the page again when F1 has a new version. Then it shows one Vue component, the main frame. An app can bring its own, as `mainFrame` in [its UI](framework-and-apps.md#the-ui-of-an-app). That of F1 is made with the same functions.

```vue
<script setup lang="ts">
import { NavigationTemplate, PluginPart, provideTemplateInside, usePage, ViewTemplate } from "@f1/sdk/vue";
import Entry from "./Entry.vue";
import View from "./View.vue";

const page = usePage();
provideTemplateInside(NavigationTemplate, Entry);
provideTemplateInside(ViewTemplate, View);
</script>

<template>
  <nav><PluginPart v-for="{ name } in page.plugins.filter(({ parts }) => parts.includes('navigation'))" :key="name" :plugin="name" part="navigation" /></nav>
  <PluginPart v-if="page.address" :key="page.address.plugin" :plugin="page.address.plugin" part="view" />
</template>
```

**What it gets:**

| From | What |
| --- | --- |
| `usePage()` | The plugins with their parts, the address with `open`, `replace` and `addressOf`, the current notifications, the themes and which one is chosen, whether the page must be loaded again, and what the app could not have on the page. All of it is reactive |
| `PluginPart` | Shows one part of a plugin: `navigation`, `view`, `status` or `tool`. A part that fails says so where it is, and the rest goes on |
| `useF1`, `appFrom` | The connection, and what the app is called, as in a plugin |

**What it must have:**

- **A component for each of the [four templates](#four-templates)** that it shows, given with `provideTemplateInside`. It shows each slot with `TemplateSlot`. A template that it leaves out is not seen, so an app without `ToolTemplate` has no search in the top bar.
- **All five slots of a view.** The Explorer has its list in `left`, so a frame without it makes the Explorer useless. `leftOpen`, `rightOpen`, `edgeToEdge` and `fullScreen` are wishes of the view, and it still works in a frame that does not know them.
- **What it shows while the address says nothing.** That of F1 opens the last view. Another one can have a page of its own to start with.
- **The notifications, `needsReload` and `problem`,** since nobody else shows them.

In the component for a template, `useTemplateUser()` gives the name of the plugin that uses it, which the link of an entry needs.

**If it fails before anything of it is seen, that of F1 is shown,** and says why. If it fails later, a text above it says so.

**An app without a page** says `hasPage: false`. Nothing is then compiled or served, also not the UI of plugins. The first client is approved with an administrator code from `bun run administrator-code`.

The code of the page loader is in `framework/main-frame/src/loader`, and that of the main frame of F1 in `frame`, which knows nothing of the loader.

## Common look

**Plain elements get the common look**: a `<button>`, `<select>`, `<input>` or `<table>` in a slot needs no class and no component. This is ordinary CSS that is not scoped. Vue's scoped styles are not in the way, because they limit only what the scoped component itself writes.

| The plugin | How |
| --- | --- |
| Uses the common look | Writes plain elements, and the colours and spacing as variables, such as `var(--f1-accent)` |
| Needs a switch, a slider, a choice, a colour, or whatever fits a value type | Uses `SwitchControl`, `SliderControl`, `ChoiceControl`, `ColorControl` or `ValueControl` from `@f1/sdk/vue`, with `label`, `v-model` and `disabled`. The page provides them, so a change reaches every plugin at once, and so does [a control of the app](framework-and-apps.md#replacing-a-control). The styles of a plugin do not change them |
| Has a value type of its own that needs another control | [Says how it looks](framework-and-apps.md#controls-for-value-types), and `ValueControl` uses it in all plugins |
| Has several parts, or divides something into tabs | Uses `TabsControl` from `@f1/sdk/vue`, with `label`, `tabs` and `v-model`. The parts of a view are in the slot `toolbar`, and are then beside the title. A tab can have a sign |
| Has a list that can be filtered | Uses `FilterChips` from `@f1/sdk/vue`, with `filters` and `v-model:chosen`. See [filters](look.md#filters) |
| Has an icon, a button with only an icon, a sign of how serious something is, or something that fails | Uses [the components](look.md#components) `Icon`, `IconButton`, `LevelSign` and `ProblemText` |
| Does something that can take longer than 1 second | Shows [`ProgressText`](look.md#progress) meanwhile |
| Has something that the user organises in folders | Uses `TreeControl` from `@f1/sdk/vue`. See [a tree of folders](framework-sdk.md#a-tree-of-folders) |
| Has something that is drawn as nodes with lines between them | Uses `DrawingArea` from `@f1/sdk/vue`. See the [drawing area](drawing-area.md) |
| Lets the user configure an object | Uses `ConfigurationEditor` from `@f1/sdk/vue`, with `object`, the ID. It has a control for each field, the checks, and the button that saves, which is disabled when everything is saved |
| Changes something | Writes its own style, which always wins. The common look is in a cascade layer (`@layer`), which loses to everything outside it, however simple the selector |
| Wants nothing of it | Puts `data-own-look` on an element. The common look stops there |

**The styles of a plugin cannot reach outside it.** A plugin that forgets `scoped` would otherwise change the buttons of everyone. F1 compiles the plugin, so it can put all its CSS inside `@scope`, which limits it to the places that the plugin fills.

Components are needed only for what plain elements cannot do.

As built:

- **The look covers** buttons, selects, text fields, checkboxes, radio buttons, switches, sliders, tables and `<h2>`. A switch is `SwitchControl`. An `<input type="checkbox" role="switch">` looks the same, but an app cannot replace it.
- **A button is filled, and a field has a border and a dark inside,** so that they cannot be mistaken for each other. The owner found them too alike until 2026-12-26.
- **Six classes are there for those who want them:** `primary` for the most important button, `danger` for one that removes something, `quiet` for one that looks like text, `card` for a box around what belongs together, `card-heading` for its heading, and `with-icon` for a button with an icon before its text.
- **What is important is seen at once:** the headline is the largest, the heading of a section is bold, the name of a field is small and quiet, and a hint is small, quiet and thin.
- **Two colours are for lines:** `--f1-border` is around what can be used and is easy to see, and `--f1-line` only divides, such as rows and cards.
- **Each port type has a colour,** such as `--f1-event`, wherever ports are drawn. They are those of the [architecture](../architecture.md#flows).
- **Eight colours are for things in a graph that must be told apart,** `--f1-series-1` to `--f1-series-8`, always in that order. Each can be told from the next also by those who do not see all colours. The names are also written.
- **The variables** are in `framework/main-frame/themes/night.css`, with a comment for each, and a plugin writes sizes with [the scales](look.md#the-scales). `--f1-control` is the height of what can be touched, which is larger on a phone. `--f1-shade` is what is laid over the page behind a dialog.
- **An app can change all of it** with [themes of its own](framework-and-apps.md#one-look-for-everything). They reach only what uses the variables and plain elements, so a plugin has no fixed colours.
- **The styles are limited while a plugin is edited too.** The page marks the places of a plugin with `data-plugin`, and its own parts inside them with `data-frame`.
- **What a plugin moves to `body`** is outside its places and gets none of its styles. A `popover` or a `<dialog>` that stays where it is written works.

## What the prototype showed

The code is on the branch `prototype/main-frame`, in `prototypes/main-frame`. Its `README.md` says how to start it. Five made-up plugins, built separately, were shown in four versions of the frame:

- **A, docked panels:** an icon column, and panels with the full height that touch each other.
- **B, top bar and cards:** one bar across the page, icons with their names, and panels as separate cards.
- **C, top bar and flat panels:** made from what the owner liked in A and B.
- **D, one dark frame:** made from what the owner said about C. It also has the icons in the top bar, and disabling.

| Tried in Edge | Result |
| --- | --- |
| The same plugins in all versions | Works, without changing a plugin |
| Resizing and collapsing panels, and remembering the size while other views are open | Works |
| Searching from any view with an icon in the top bar, and opening what was found in the Explorer | Works, because what is selected is a part of the web address |
| Quiet text on the dark colours | Its contrast is at least 6.0, and 4.5 is the usual minimum |
| The common look in slots, changed by a plugin, and left by a plugin | Works |
| A careless `button { ... }` in one plugin | Changes the buttons of another plugin without `@scope`, and does not with it |
| Setting the font size on the root of the page | A mistake: it changes what `rem` means for every plugin. It belongs on `body` |

**Not tried:** Firefox and Safari, of which Firefox was [tried later](look.md#components), dialogs and menus that are placed outside the plugin's own places, a plugin in the [fallback](../architecture.md#developing-and-deploying-plugins-separately), and real data.
