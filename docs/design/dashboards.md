# Dashboards design

Pages that a developer or an administrator puts together from cards. The owner has decided the main lines and approved the proposal, 2026-12-26. The details were chosen by the assistant. Terms are defined in the [glossary](../../GLOSSARY.md), and what is built is in the [spec](../../plan/10.1-dashboards/spec.md).

```
+-----------------------------------------------------------+
| [<] Living room                     [<>]             Edit |
+--------------+--------------------------------------------+
| Search       | Lamps                                      |
|  Home        | +----------------+ +----------+ +--------+ |
|    Living .. | | Reading lamp   | | Outside  | | Power  | |
|    Kitchen   | | On        [x]  | |  3.2 °C  | |  42 W  | |
|  Wall        | | Brightness -o- | | __/‾\__  | | _/‾\_  | |
|              | +----------------+ +----------+ +--------+ |
+--------------+--------------------------------------------+
```

## The objects

The plugin is called `dashboard`. Its plugin server keeps the dashboards, which are [persistent](core-db.md#what-is-held-and-saved). They are therefore in the backup of F1, and can be looked at also while the plugin server does not run.

| Object | Outputs | Calls |
| --- | --- | --- |
| `dashboard/dashboards` | `tree`, the folders with the dashboards in them, and `made`, how many have ever been made | `create`, `addFolder`, `renameFolder`, `removeFolder`, `moveInTree` |
| A dashboard, such as `dashboard/board-3`, with the type `dashboard.board@1` | `layout`, what is on it. `version`, which goes up each time it is saved. `changedByAgent`, while a [change by an agent](#what-an-agent-changes) can be taken back | `save`, `bringBack`, `keepChange`, `rename`, `remove` |

```ts
interface Layout {
  screen: "phone" | "tablet" | "computer";
  format: string; // Such as "16:10", or "10:16" when it is portrait
  columns: number; // What the aspect ratio has
  cards: Card[];
}
type Card = { key: string; x: number; y: number; width: number; height: number } & (
  | { type: "object"; object: string; name?: string; ports?: string[]; hides?: ("heading" | "ports" | "body")[]; look?: string }
  | { type: "value"; object: string; output: string; name?: string; hidesGraph?: true; gauge?: { min: number; max: number } }
  | { type: "heading"; text: string }
  | { type: "page-link"; to?: string; name?: string; icon?: string; textSize?: "small" | "large" | "largest" }
  | Group // With `values`, the outputs in its heading. See self-filling cards
);
```

- **All the calls need the access level Change,** which developers have. What a card controls needs Use on that object, as everywhere else. A card for an object that may only be read shows the values without controls, and why.
- **The number of a dashboard that is removed is not used again,** since an address that somebody has kept would otherwise lead to another one.
- **The plugin server refuses a layout that is wrong,** such as cards that overlap or are outside the grid.
- **A layout without `format`** is from before dashboards had one, and gets the aspect ratio that its screen begins with.
- **A layout without `columns`** is from when the grid was four times as coarse, before 2026-12-27. The type of a card was called `kind` at first. The plugin server and the page both convert such a dashboard, so it looks the same, also one from an old backup.

## The grid

A dashboard is made for an [aspect ratio](dashboard-aspect-ratios.md), such as 16:10 landscape, which decides how many columns it has. It is made larger or smaller as a whole until it fills the width.

- **A step is 17 pixels down, and about 40 across, or 25 on a phone,** before the dashboard is made larger or smaller. Cards are placed and sized in whole steps, with 8 pixels between them. While editing, every fourth step has a line.
- **The smallest card is 3 steps wide and high,** which is 43 pixels high. That is enough for a button. A card of up to 4 rows leaves out its heading, so that there is room for what is used on it.
- **Cards never overlap.** One that is put on others pushes them down, and those push the next ones. While a card is dragged, the others are always where they would be if it was let go there. Empty places stay empty.
- **On a screen that is far too small for it,** the dashboard keeps its real size. The columns get narrower, and when a step across would be less than 17 pixels, the cards are placed again in the order that they are read, in 32 or in 16 columns. With 16 columns, the cards of a wider dashboard are below each other, and a card with a device is as high as it needs to be. Nothing of this is saved.
- **What is on a card has the same size on a screen that is touched,** so that a card shows the same on a tablet as where it was made. A control is 32 pixels high there, and not 44 as elsewhere on such a screen. When the cards are below each other on a phone, they grow, and the controls are 44.

## The cards

- **An object** has its name and the ports that are chosen, each with its control or its value. Without a choice, it has the first three that the object describes, which are what [matters most](core-db.md), without settings and without whether it can be reached. A call without arguments is a button.
- **What has a look as a node in a flow has it on a card too,** for the blocks of flows and for the devices of any plugin. See [the slots](#the-slots-of-a-card-and-of-a-node).
- **A plugin can also give a type a look made for cards,** with [the SDK](#a-look-for-a-type). History does so for its saved views.
- **What is on is seen from afar:** the card of a lamp has the colour of its light, and any other the accent. The switch is in the heading, with "On, 50 %, 2700 K" below the name.
- **A value** is one output in text that is as large as the card allows. Below it is its last day, as a line for a number and a band for true, false and choices. An event shows when it last happened during the last day. A click leads to the output in Browse, with `historyPath` from `@f1/history-sdk`.
- **A number can also be a gauge,** from a lowest to a highest value. These are the limits of its value type from the start, or else a round number above what the value is, and can be changed.
- **What is in a flow can be on a dashboard,** since its blocks are objects like everything else. A button, a slider and a graph look as they do in the flow, and the name on the card leads to the block there. A block shows what the flow that runs has, so a change is seen when it is deployed.
- **A heading** is a text without a box.
- **A page link** is a button that leads to another dashboard, to any other place in F1, or to a page on the web, which opens in a tab of its own.
  - One chooses among the dashboards, or pastes an address from the browser. An address in F1 is saved without the server, such as `#/history/browse:view=...`, so that it works whichever name F1 is opened by.
  - It is called what the dashboard is called, unless the user gives it a name.
  - From a dashboard that fills the screen, the next one does so too, so a tablet on the wall can go between them.
  - It can have an icon and another size of the text, which the icon follows. The icon is above the name on a high card and beside it on a low one, and alone on the smallest when the name has no room. The icons are in `icons.ts` of the plugin, drawn for F1, so that no library is needed.
  - Only `http`, `https` and places in F1 are accepted, since other addresses could run a program in the page.
- **A group** finds its objects by itself, such as all lamps. See [self-filling cards](self-filling-cards.md).
- **What a card shows is said when it cannot be used:** that the object is gone, or that it does not answer, with a red triangle and when it was last seen instead of its controls.

## Editing

- **"Edit" shows a list of what can be added at the left, and what can be changed about the selected card at the right.** Without a selected card, that is the dashboard itself. The controls on the cards do nothing meanwhile.
- **At the top are a heading, a page link and a group,** and below them the list of objects.
- **The list has a search, and the common [filters](look.md#filters) for [each tag](framework-sdk.md#tags), such as the room, the type, where something comes from, and the flow.** It shows all that belongs to the home from the start, and the [system objects](core-db.md#system-objects) when one asks for them. Where something comes from is the plugin or other client that owns it, such as Home Assistant or Flows, so a new plugin is there by itself. With a flow, it has the blocks of the flow and the objects that its links join, which are found by the tags `flow` and `links`, so the dashboards do not know the flow plugin. A flow is there when it has been deployed. "Values" beside an object lists its single values.
- **The headline of the right panel says what the card is:** an object, a flow node, a value, a heading, a page link or a group. Below it is where that belongs, such as "Warmth, in the flow Warm water".
- **One chooses what a card with an object shows:** the heading, the body when its look has one, and each port. What the look has removed cannot be chosen. A look that fills the whole card is one part, so there is nothing to choose. "As from the start" gives back what the look begins with.
- **A new card is as high as it needs to be,** and is put in the first place with room for it. "Fit to its content" in its details gives one that is there already the height that it needs.
- **The dashboard is a sheet with its [aspect ratio](dashboard-aspect-ratios.md#editing),** with a line where the screen ends.
- **Dragging a card moves it, and dragging its corner resizes it.** With the keyboard, the arrow keys move the card, Alt and the arrow keys resize it, and Delete removes it.
- **Nothing changes for others before "Save".** What is not saved is kept as long as the page is not loaded again, so one can look something up elsewhere in F1. The browser asks before the page is closed while the dashboard is being edited, and not when one has gone elsewhere in F1.
- **If somebody else has saved meanwhile,** the page says so, and Save replaces it.
- **A finger scrolls the page** until it has selected a card, which it can then move and resize.
- **On a phone, one can only look,** and use the controls.

## What an agent changes

An [AI agent](mcp.md) makes and changes dashboards with the tools of `dashboard/mcp-tools`. The guide that it reads is in `agent-guide.ts` of the plugin.

- **A change is seen at once,** since a dashboard has no draft. The page then says that an agent has changed it, with a button that brings back the one before and one that keeps the change. Saving the dashboard keeps it too.
- **What comes back is what was there before the agent began,** however many times it has saved since. A dashboard that an agent has made has nothing before it. When the agent changes it more than an hour later, what was there can be brought back, since somebody can have begun to use it.
- **An agent does not overwrite what somebody has saved meanwhile.** It says which version it has read, in `basedOn` of `save`, and is refused when there is a newer one. The page does not say it, since it [asks the user](#editing).
- **The tools check more than the page has to:** that the objects, the outputs and the dashboards on the cards exist. All that is wrong is said at once.

## Full screen

- **F11 and the button "Show only the dashboard" leave only the cards,** without the top bar, the navigation, the panels, the footer and the name of the dashboard. F11, Escape or the button in the corner lead back. The button is seen for three seconds after somebody has moved the mouse or touched the screen.
- **Only the page changes, and never the browser or its window,** as the owner decided 2026-12-26. It first also filled the screen with the browser, which made F11 and the button do different things in different places. Whoever wants the menus of the browser gone too, such as on a tablet on the wall, uses the button of [the main frame](main-frame.md#decided-by-the-owner) for it. In F1 as [an app](docker.md#an-app-on-the-tablet), only the bars of the device are left.
- **The icon of the button is unlike that of the main frame,** which hides the menus of the browser, since the two were mistaken for each other.
- **It takes all of the width,** as everywhere, whichever screen it is made for. The owner asked for it, 2026-12-27.
- **A dashboard that is being edited can fill the screen too,** to see how it will be. The editing goes on afterwards.
- **It is in the address,** `#/dashboard/board-3:full`, so a tablet can open it that way.
- **The frame has it as `full-screen`** of [`ViewTemplate`](main-frame.md#four-templates), so any view can use it.

## A look for a type

The SDK is `@f1/dashboard-sdk`, in `plugins/dashboard/sdk`. A plugin fills the template `dashboard.card@1` as it does [in the Explorer](object-ui.md) and [in flows](node-ui.md):

```vue
<!-- LampCard.vue -->
<script setup lang="ts">
import { CardTemplate } from "@f1/dashboard-sdk";
defineProps<{ id: string }>();
</script>

<template>
  <CardTemplate>
    <template #body="{ width, height }"><Dimmer :lamp="id" :width="width" :height="height" /></template>
  </CardTemplate>
</template>
```

```ts
export default definePluginUi({ fills: [fillTemplate(CardTemplate, { type: lamp, title: "Lamp", component: LampCard })] });
```

The slots are [below](#the-slots-of-a-card-and-of-a-node). `min-height` is the least height of the body, and with `to-edges` there is no space around it. `size` in `fillTemplate` is how large a new card is, in pixels.

- **Which look is shown** follows [the rule of the Explorer](object-ui.md#which-one-is-shown), first among the looks made for cards, then among those of nodes. Without any, it is the generic one. For each card, one can choose another one.
- **A look that fails is replaced by the generic one,** and the card says why.

## The slots of a card and of a node

A plugin needs only one look, that of [the node](node-ui.md). An adapter shows it on a card, by filling the slots of the card with those of the node:

| Slot of a node | On a card | Without it, the card has |
| --- | --- | --- |
| `node`, everything inside the frame | `card`, everything out to the edges | The parts below |
| `heading` | `heading` | The name, which leads to the Explorer, or to the block in its flow |
| `icon`, `title` | Together in `heading` | No icon, and the name |
| `inputs`, `calls`, `outputs` | `ports`, below each other | The ports with their controls |
| `input:<name>`, `call:<name>`, `output:<name>` | The same names | That port with its control |
| `body` | `body`, out to the edges | Nothing |
| The marks for links | Left out | |

- **A slot that is filled with nothing removes what is there,** in both.
- **A card with a body begins with only the ports that the look has made something for.** In a flow, the others are there to be linked, and here they would take the room of the body. The user can add them.
- **An input of a block is shown only when something is linked to it,** such as the values of a graph.
- **An input and an output with the same name share a row** on a card, and have a row each on a node. A card therefore has one slot for all ports, and no groups.
- **`min-height` counts on a card too, and `min-width` does not,** since the user decides how wide a card is. When a card is too low, the rows of the ports go first.
- **The look gets the same `node`** as in the flow, with the name that the user has given the card. `isSelected` and `canEdit` are always false. A device has no `settings` and no `sources` here.
- **The adapter is `NodeOnCard` in `@f1/flow-sdk`,** which the flow plugin offers, since it knows how a block is set and what is linked to it. Without the flow plugin, the cards are generic.
