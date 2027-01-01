# Object UI design

How a plugin decides what its own objects look like in the Explorer. The owner has decided [the rules](../../plan/5.4-object-ui-from-plugins/spec.md#decisions). The names and details here were chosen by the assistant while the owner was away, 2026-12-24. Terms are defined in the [glossary](../../GLOSSARY.md).

A plugin that does nothing gets the [generic look](explorer.md#the-selected-object). One that wants something else fills a [template](framework-sdk.md#templates), one tab at a time:

```vue
<!-- HeatPump.vue -->
<script setup lang="ts">
import { Card, HistoryGraph, ObjectTemplate, PortTable } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
</script>

<template>
  <ObjectTemplate>
    <template #control="{ object }">
      <p>{{ object.outputs.outdoor?.value }} °C outside</p>
      <PortTable :ports="['on', 'target', 'mode']" />
      <Card title="Inside, the last day" spaced><HistoryGraph output="indoor" /></Card>
    </template>
    <template #links />
  </ObjectTemplate>
</template>
```

```ts
// The entry point of the UI of the plugin
export default definePluginUi({ fills: [fillTemplate(ObjectTemplate, { type: heatPump, title: "Heat pump", component: HeatPump })] });
```

This has a tab "Control" of its own, with three of the ports in the usual table, and removes the tab "Links". The other tabs are generic.

## The slots of `explorer.object@1`

**A plugin replaces a whole tab, and nothing smaller.** The owner decided that 2026-12-26, to keep it simple. Until then, each card and each row had a slot.

| Slot | Is the tab |
| --- | --- |
| `control` | Control: the ports |
| `configuration` | Configuration, with what is recorded |
| `links` | Links, with the subscribers |
| `about` | About: the facts and the user tags |
| `debug` | Debug |

- **A slot that is left out is the generic tab.** One that is filled with nothing removes the tab, so `<template #links />` hides the links, and a `v-if` in it can do so for a while.
- **A slot can add a tab that the generic look leaves out,** such as Configuration on an object that has none.
- **The top with the name is always generic,** and so are the messages about an object that is offline or gone.
- **Every slot gets `object`,** which is the object as it is now.
- **The component gets the `id` of the object,** and can also use the object as any other program does, with `useF1`.

## Which one is shown

- **A UI is for an object type,** and not for a single object. The first type in the list of the object that has one decides, since the [most specific type is first](core-db.md).
- **Of several for the same type,** that of the owner of the object is first, and then the plugin that was installed first.
- **The user can always see the generic look.** With one UI, there is a small button for it. With several, a small list has all of them and "Generic".
- **The choice is for all objects with the same types,** and lasts until the page is loaded again. It is not saved, so that a UI that was once turned off does not stay forgotten.
- **One that cannot be shown is replaced by the generic look,** and a line above it says why. If it fails later, such as after a click, it stays, with the text above it. It can wait for something before it is drawn, with `await` in its `setup`.
- **What the plugin cannot change** is the choice itself and the [history window](explorer.md#the-history-of-an-output).

## What a plugin can build with

**A change of the look must reach every plugin at once.** What a plugin imports is therefore only a name, and the page or the Explorer provides the component. The controls are part of the common look and belong to the framework. What is about objects belongs to the Explorer.

| From | Component | Is |
| --- | --- | --- |
| `@f1/sdk/vue` | `SwitchControl` | On and off |
| | `SliderControl` | A number between two others |
| | `ChoiceControl` | One of several values |
| | `ColorControl` | A colour |
| | `ValueControl` | The control that fits a value type, also for a number or a text |
| | `TabsControl` | Tabs, of which one is open |
| | `TreeControl` | A tree of folders that the user organises |
| | `DrawingArea` | [Nodes with lines between them](drawing-area.md), which are moved and linked |
| | `ConfigurationEditor` | The configuration of an object, with all that is needed to change it |
| `@f1/explorer-sdk` | `PortTable` | The table of the generic tab "Control", with the controls, values and history. `ports` has the names of those to show, in that order |
| | `Card` | A box with a title. `count` tells how many things are in it, and `spaced` puts space around what is not a row |
| | `Row` | A row with a name, a description and anything at its right edge. The slot `below` has the whole width, and `dimmed` is for what cannot be used |
| | `HistoryGraph` | The history of an output: a graph, a band or a list, as in the history window. `range` is an hour, a day, a week, a month or a year, up to now, and `object` is for the output of another object |

- **All controls work the same way:** `label`, `v-model` and `disabled`. A slider tells the value when the user lets go, and not all the way.
- **A number can be typed at every slider.** A click on its number shows a field in its place. So does a double click on the slider, or Enter, since the number is not shown where it is beside the slider already. Enter and leaving the field set the number, and Escape does not. It becomes the nearest number that the slider can have, within its limits and a whole number of steps.
- **A control shows what it is given,** and cannot know that a value was refused. Give it what the user asked for until the object has it or has refused it, as `use-inputs.ts` in the plugin template does.
- **Those of the Explorer work only inside an object that the Explorer shows,** which can also be [in another plugin](explorer.md#in-other-plugins). Elsewhere, there is a short text in their place.

## How it is connected

- **The page only connects names,** as it does for [the frame](main-frame.md#four-templates). `fills` in the UI of a plugin says: for this template and this type, use this component. `useFills(ObjectTemplate)` gives the Explorer all of them, and the flow editor does the same [for nodes](node-ui.md). `looksFor` in the SDK decides the order for both.
- **Styles stay where they belong.** Those of the plugin count only in what it fills, and those of the Explorer only in the rest, although the two are inside each other. The SDK marks the borders each time a plugin provides a template, so neither has to think of it.
- **The UI of a plugin is compiled again when a plugin SDK that it uses has changed,** or any other package that it depends on, directly or through another, and that is developed next to it.

## The plugin template

`plugins/plugin-template` has made-up objects that show what is possible. One [copies it](../plugin-guide.md#begin-with-the-plugin-template) to begin a new plugin. It is only there when F1 is started with `--template`, such as `bun start --template` or `bun run dev --template`, so that there are no made-up objects in daily use. When F1 is started without it again, the objects are gone. What was set on them and their history stay, as for any plugin that is removed.

| Object | Look | Shows |
| --- | --- | --- |
| Made-up tank | "Tank" | A tab "Control" of its own with some of the ports in the usual table, no tab "Links", and the rest generic. Its ports also show the heading for [settings](core-db.md#settings) in the generic look |
| | "Control panel" | A look that is entirely its own, with the controls of F1 and a history graph. It shows what the owner refuses, such as another mode while the pump is at full power |
| Made-up bell | "Bell" | A large button and a list of when it was pressed in the tab "Control", and a generic tab "Configuration" with a value that it refuses: an empty greeting |

The first time, it makes up a day of history, so that the graphs have something to show.
