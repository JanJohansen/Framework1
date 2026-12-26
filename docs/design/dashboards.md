# Dashboards design

Pages that an administrator puts together from cards. The owner has decided the main lines and approved the proposal, 2026-12-26. The details were chosen by the assistant. Terms are defined in the [glossary](../../GLOSSARY.md), and what is built is in the [spec](../../plan/10.1-dashboards/spec.md).

```
+-----------------------------------------------------------+
| [<] Living room                     [ ] Full screen  Edit |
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
| A dashboard, such as `dashboard/board-3`, with the type `dashboard.board@1` | `layout`, what is on it | `save`, `rename`, `remove` |

```ts
interface Layout {
  screen: "phone" | "tablet" | "computer";
  cards: Card[];
}
type Card = { key: string; x: number; y: number; width: number; height: number } & (
  | { kind: "object"; object: string; name?: string; ports?: string[]; look?: string }
  | { kind: "value"; object: string; output: string; name?: string; hidesGraph?: true; gauge?: { min: number; max: number } }
  | { kind: "heading"; text: string }
);
```

- **All the calls are for administrators.** What a card controls is not: whoever may set an input elsewhere can do so here.
- **The number of a dashboard that is removed is not used again,** since an address that somebody has kept would otherwise lead to another one.
- **The plugin server refuses a layout that is wrong,** such as cards that overlap or are outside the grid.

## The grid

| Made for | Columns | Widest |
| --- | --- | --- |
| Phone | 4 | 30 rem |
| Tablet | 8 | 64 rem |
| Computer | 12 | All of it |

- **The columns share the width, and a row is 56 pixels high, with 12 between the cards.** Cards are placed and sized in whole steps.
- **Cards never overlap.** One that is put on others pushes them down, and those push the next ones. While a card is dragged, the others are always where they would be if it was let go there. Empty places stay empty.
- **When a column would be narrower than 56 pixels,** the cards are placed again in the order that they are read, in 8 or in 4 columns. With 4 columns, the cards of a wider dashboard are below each other, and a card with a device is as high as it needs to be. Nothing of this is saved.

## The cards

- **An object** has its name and the ports that are chosen, each with its control or its value. Without a choice, it has the first three that the object describes, which are what [matters most](core-db.md), without settings and without whether it can be reached. A call without arguments is a button.
- **A plugin can give a type a look of its own,** with [the SDK](#a-look-for-a-type). History does so for its saved views.
- **A value** is one output in large text. Below it is its last day, as a line for a number and a band for true, false and choices. An event shows when it last happened during the last day. A click leads to the output in Browse, with `historyPath` from `@f1/history-sdk`.
- **A number can also be a gauge,** from a lowest to a highest value. These are the limits of its value type from the start, or else a round number above what the value is, and can be changed.
- **What is in a flow can be on a dashboard,** since its blocks are objects like everything else. A slider and a button have their controls, and a graph is drawn as in the flow, for which the flow plugin has [a look](#a-look-for-a-type). Any other plugin can do the same for its blocks.
- **A heading** is a text without a box.
- **What a card shows is said when it cannot be used:** that the object is offline, or gone.

## Editing

- **"Edit" shows a list of what can be added at the left, and what can be changed about the selected card at the right.** Without a selected card, that is the dashboard itself. The controls on the cards do nothing meanwhile.
- **The list has a search, and filters for the kind, the room and the flow.** With a flow, it has the blocks of the flow and the objects that its links join, which are found by the tags `flow` and `links`, so the dashboards do not know the flow plugin. A flow is there when it has been deployed. "Values" beside an object lists its single values.
- **Dimmed lines show where a screen ends** when the dashboard fills it. A row is equally high everywhere, so a line is right also while the panels make the grid narrower.

  | Made for | Lines |
  | --- | --- |
  | Phone | 16:9 with 360 × 640, 19.5:9 with 390 × 844 |
  | Tablet | 16:9 with 1280 × 720, upright 3:4 with 768 × 1024 |
  | Computer | 16:9 with 1920 × 1080, 16:10 with 1920 × 1200, and the screen that one sits at, when it is another one |

- **Dragging a card moves it, and dragging its corner resizes it.** With the keyboard, the arrow keys move the card, Alt and the arrow keys resize it, and Delete removes it.
- **Nothing changes for others before "Save".** What is not saved is kept as long as the page is not loaded again, so one can look something up elsewhere in F1. The browser asks before the page is closed while the dashboard is being edited, and not when one has gone elsewhere in F1.
- **If somebody else has saved meanwhile,** the page says so, and Save replaces it.
- **A finger scrolls the page** until it has selected a card, which it can then move and resize.
- **On a phone, one can only look,** and use the controls.

## Full screen

- **F11 and the button show only the cards,** without the top bar, the navigation, the panels, the footer and the name of the dashboard. F11, Escape or the button in the corner lead back. The button is seen for three seconds after somebody has moved the mouse or touched the screen.
- **Only the page changes, and never the browser or its window,** as the owner decided 2026-12-26. It first also filled the screen with the browser, which made F11 and the button do different things in different places. Whoever wants the menus of the browser gone too, such as on a tablet on the wall, installs the page as an app or uses the menu of the browser.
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

| Slot | Is | Left out |
| --- | --- | --- |
| `heading` | The name at the top | The name, which leads to the Explorer |
| `body` | Everything below, with its `width` and `height` in pixels | The ports with their controls |

- **Which look is shown** follows [the rule of the Explorer](object-ui.md#which-one-is-shown). For each card, one can choose another one or the generic look.
- **A look that fails is replaced by the generic one,** and the card says why.
