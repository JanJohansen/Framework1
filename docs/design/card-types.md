# Card types from plugins design

**Proposed 2026-12-27, agreed 2026-12-30, and not built yet.** A plugin can add its own types of cards to [dashboards](dashboards.md), beside the heading, the page link and the group. The owner asked for it, and whether it should reuse the [node UI](node-ui.md).

## What a plugin can do today

A plugin decides how an *object* looks on a card, with `CardTemplate` or with the look of its node. The history does so for its saved views. What it cannot do is add a card that has no object behind it, such as a clock, a picture from the web or a list of its own. Those types are built into the dashboard plugin.

## The design

**The way of doing it is reused, and the template is a new one.** A plugin already fills templates with `fillTemplate`, and a card type is one more thing to fill. `NodeTemplate` itself does not fit, since it is made of an object, its ports and its links, and these cards have none of them.

**The first new card is a clock,** in the plugin template or as a real one.

```ts
import { fillCardType } from "@f1/dashboard-sdk";

export default definePluginUi({
  fills: [
    fillCardType({
      type: "clock.clock@1",
      title: "Clock",
      description: "The time, and the date if one wants",
      size: { width: 200, height: 90 },
      settings: {
        showsDate: { name: "Show the date", valueType: "boolean@1", value: true },
      },
      component: ClockCard,
    }),
  ],
});
```

```vue
<!-- ClockCard.vue -->
<script setup lang="ts">
import { OwnCardTemplate, type OwnCard } from "@f1/dashboard-sdk";
defineProps<{ card: OwnCard<{ showsDate: boolean }> }>();
</script>

<template>
  <OwnCardTemplate>
    <template #body="{ width, height }"><Clock :width="width" :height="height" :shows-date="card.settings.showsDate" /></template>
  </OwnCardTemplate>
</template>
```

`fillCardType` makes an ordinary fill with a little more in it. The page passes all of a fill on, so nothing in the framework has to change.

### The slots

| Slot | Is | Left out |
| --- | --- | --- |
| `card` | Everything out to the edges of the card, such as for a button | The parts below |
| `heading` | The name that the user has given the card | The name, if there is one |
| `body` | All the space that is left | Nothing |

They mean the same as those of [`CardTemplate`](dashboards.md#the-slots-of-a-card-and-of-a-node), without the ports.

### What the component gets

| In `card` | Is |
| --- | --- |
| `settings` | What the user has chosen, and the usual value of what has not been chosen |
| `name` | What the user calls it, if anything |
| `isEditing`, `isFull` | Whether the dashboard is being edited, and whether it fills the screen |

It uses `useF1()` for everything in F1, as any other component.

### The editor

- **Without doing anything, a card type gets one.** The right panel makes a field for each setting from its value type, as for the settings of blocks in flows.
- **A plugin can make its own instead,** by giving `editor`, a component that is shown in the right panel. It gets `card`, and emits `change` with the settings that are different. The icons of the page link need that.
- **Name, size and "Remove the card" are always there,** and belong to the dashboard.

### A card that shows other cards or grows

A group needs two things more, which can come after the rest:

- **`least-height` on the template,** in pixels. The card grows when it needs more, and what is below it moves down, as for a group.
- **`ObjectOnCard`,** a component that the dashboard offers. It shows any object with its usual look, so that a plugin can make a group of its own.

## On the dashboard

- **They are in the list at the left,** as buttons beside "+ Heading", with the title of the plugin when one points at them.
- **It is saved** as `{ type: "own", cardType: "clock.clock@1", settings: { … }, name? }`.
- **The plugin server checks only the size and the form of the settings.** Card types exist only in the page, so it cannot know which settings are right. The card gets the usual value of a setting that does not fit.
- **A card whose plugin is gone stays,** says which type is missing, and keeps its settings until the plugin is back. One that fails says why, and the rest of the dashboard goes on.

## The built-in ones

The heading and the page link are moved to the same way, as the blocks of the flow plugin use `fillTemplate` themselves. It shows that the way is enough, and what they look like does not change. The group, the value and the object stay as they are at first, since the grid and the list know them.

## The guide

The [guide for plugin developers](../plugin-guide.md) gets one section, "What a plugin shows on a dashboard", which first tells the ways apart:

| The card shows | Use |
| --- | --- |
| An object that has a look in flows | Nothing more |
| An object that is to look different on a dashboard | `CardTemplate` |
| Something without an object, or with settings of its own | `fillCardType` |
