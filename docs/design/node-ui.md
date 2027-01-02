# Node UI design

How a plugin decides what a node looks like in the [flow editor](flows.md#the-flow-editor), how nodes are resized, and the first block that uses it: a graph. The owner has decided the main lines and approved the design, 2026-12-25. The details were chosen by the assistant. How far it is built is in the [plan](../../plan/README.md). Terms are defined in the [glossary](../../GLOSSARY.md).

**The owner decided:**

- The flow editor has a generic template, which is what a node looks like by default. A plugin owns what its nodes look like, and fills the slots of the template with ordinary Vue code, as it does in [the main frame](main-frame.md#four-templates) and in [the Explorer](object-ui.md).
- **A plugin can also remove what it does not want,** such as the heading or the inputs. A node can be just one big button with one output that sends an event, or a slider with a heading and one output.
- A graph is a block of its own, "Graph", which up to four numbers or booleans are linked to.
- The history gives the earlier values, if they are recorded, and the linked sources give the next ones.
- Every node can be resized, and follows the grid. The time that a graph shows is a setting.
- Numbers with different units have a plot each in a graph.
- Graphs are drawn with D3.js.

## A look for a type

The same look is used [on dashboards](dashboards.md#the-slots-of-a-card-and-of-a-node), where the slots become those of a card.

A node without a look of its own is drawn as today. A plugin gives one to a type, and fills as much of it as it likes:

```vue
<!-- LampNode.vue -->
<script setup lang="ts">
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
defineProps<{ node: NodeInfo }>();
</script>

<template>
  <NodeTemplate :min-height="60">
    <template #body="{ width, height }"><Dimmer :lamp="node.objectId" :width="width" :height="height" /></template>
  </NodeTemplate>
</template>
```

```ts
export default definePluginUi({ fills: [fillTemplate(NodeTemplate, { type: lamp, title: "Lamp", component: LampNode })] });
```

`NodeTemplate` is in a new package, `@f1/flow-sdk`, in `plugins/flow/sdk`. It has only names and types, and the flow editor provides what they show.

### The slots of `flow.node@1`

| Slot | Is | Left out |
| --- | --- | --- |
| `node` | Everything inside the frame | Generic |
| `heading` | The heading | Generic |
| `icon`, `title` | The two parts of the heading | Generic |
| `inputs`, `calls`, `outputs` | The rows of all ports of that type | Generic |
| `input:<name>`, `call:<name>`, `output:<name>` | What is beside the mark of one port: its label and its value | Generic |
| `body` | Below the ports, with all the space that is left | Nothing |

- **A slot that is filled with nothing removes what is there,** as in the Explorer. So `<template #heading />` gives a node without a heading, and `<template #inputs />` one without inputs.
- **A port that has a link is always there,** also when the look has removed it, so that the link has somewhere to end.
- **The user can hide any other port,** as on [any node](flows.md#the-flow-editor). What a look has removed cannot be chosen.
- **`node` and `body` get their `width` and `height`** in the pixels of the flow graph. They do not change when the user zooms.
- **The slot of a port gets `port`,** with its name, label, description and value.

| Property | Is |
| --- | --- |
| `min-width`, `min-height` | How small the body can be, or the whole node when `node` is filled. Without `min-height`, there is no space for a body, unless the user makes the node higher |
| `marks-only` | The ports have no rows. Their marks are at the edges, evenly spread beside the body. It is always so when `node` is filled |

A node that is only a button is therefore:

```vue
<NodeTemplate :min-width="120" :min-height="60">
  <template #node><button type="button" @click="press">{{ node.name }}</button></template>
  <template #calls />
</NodeTemplate>
```

### What the component gets

The property `node` is plain data that changes with the node:

| In `node` | Is |
| --- | --- |
| `objectId`, `object` | The live object that the node shows. `object` is missing for a block that has not been deployed |
| `name`, `settings` | As they are in the flow graph now, also before they are deployed |
| `sources` | For each input that has links, the outputs that they come from: the address, a name that a user can read, and the value type |
| `isSelected`, `canEdit` | Whether the node is selected, and whether the user can change the flow graph. Somebody who cannot may still use a button in it |

### Which look is shown

- **The rule is that of the Explorer:** the most specific type, then the owner of the object, then the plugin that was installed first. The function moves to the framework SDK, so that there is one rule and not two.
- **The user can choose the default UI,** or another one, in the tab "Node" of the panel on the right. The choice is saved in the flow graph, since it is about this node.
- **A look that fails is replaced by the default UI,** and the node says why.
- **Blocks of the flow plugin use the same way.** Graph is registered with `fillTemplate` like any other look, which shows that the template is enough for it.

### Clicks and dragging

- **What a plugin shows belongs to the node,** so dragging it moves the node, and the wheel zooms.
- **A button is pressed with a click, and moves the node when it is dragged.** A node that is only a button can therefore be moved too.
- **Fields, sliders and what has the attribute `data-own-pointer`** keep the pointer for themselves.
- **What scrolls has the attribute `data-own-wheel`.** The wheel then scrolls it when there is something to scroll, and zooms with Ctrl.
- **Clicking anything in a node also selects it,** so that its settings are at the right.

## The size of a node

- **Every node can be resized,** by dragging its right edge, its lower edge or the corner between them. With the keyboard, Alt and the arrow keys do it for what is selected.
- **The size follows the grid,** and so does the place. Both use the dots that are seen, which are 20 pixels apart. Places are in steps of 10 today. A node that is between the dots stays there until it is moved.
- **A node never becomes smaller than what is in it.** If it gets more ports, it grows, and it returns to the size that the user chose when they are gone.
- **What the space is used for:** the body gets all of it. A node without a body shows more of its labels and values when it is wider. When it is higher, there is only more room below the ports and "10 more".
- **A double click on the corner** gives the node the size that it has by itself.
- **`width` and `height` are saved in the flow graph,** and are missing for a node that nobody has resized. They come along when it is copied and exported. Resizing is one step to undo, and deploying it does not start the flow again.

## The blocks Button and Slider

They are in the category Controls, and are the two examples of the owner. Both work as soon as the flow is deployed, for everybody who can see the flow.

| Block | Looks like | Output | Hidden |
| --- | --- | --- | --- |
| Button | One big button with the name of the node | `pressed`, an event that carries `true` | The call `press`, which does the same |
| Slider | A heading, and a slider that is as wide as the node | `value`, a number | The input `value`, which moves the slider |

- **The settings of a slider** are the lowest and the highest value, the step and the unit. It begins at the lowest value, and keeps its value when F1 is started again.
- **What is hidden is there all the same.** With the default UI, it can be linked, and it then stays visible.

## The block Graph

It is in the category Display, and is 360 × 240 pixels when it is new.

```
+------------------------------------------+
| ~ Graph                                  |
●■ Kitchen temperature             21.4 °C |
●■ Garden temperature               3.2 °C |
◆■ Heating                            true |
|  22 |      ____/‾‾‾\____                 |
|  12 |  ___/                              |
|   2 |‾‾‾‾‾‾‾‾\______________             |
|      ▆▆▆▆▆▆        ▆▆▆▆▆▆▆               |
|      13:15    13:30     13:45     14:00  |
+------------------------------------------+
```

| Setting | Is |
| --- | --- |
| Time | 10 minutes, an hour, 6 hours, a day or a week. An hour from the start |

- **It shows up to four values.** It begins with one input, and [gets another one](flows.md#inputs-that-come-as-they-are-needed) when the last one is taken.
- **An input takes a number or a boolean.** Other outputs do not match when a link is drawn, and the reason is shown.
- **The rows of the inputs are the key to the graph:** each has the colour of its line, the name of what is linked and the latest value. So the graph needs no other key.
- **A number is a line with steps,** since a value holds until the next one. Where values are compacted, the area from the lowest to the highest is behind it.
- **A boolean is a band** at the bottom, filled while it is true.
- **Numbers with the same unit share a plot. Those with another unit have a plot of their own,** below the first, with the same axis of time. Two scales in one plot would show crossings that mean nothing.
- **Where nothing is known, there is a gap,** as in the Explorer.
- **Pointing at the graph** shows a line, and the rows then have what every value was at that moment. An average has the sign ø.
- **When the node is small,** it leaves out the axes before the lines.

### Where the values come from

**The graph reads the sources, and not its own inputs.** F1 records outputs only, so what is linked to the graph already has the history. Nothing is recorded twice, and the graph has something to show as soon as a link is drawn, before the flow is deployed.

- **One subscription for each source** gives its history and what happens afterwards. The [SDK](framework-sdk.md) can do that already.
- **A source that is not recorded** begins empty and is drawn from the moment when the flow is opened. The panel on the right says which ones they are, and leads to the Explorer, where an administrator can start recording. The outputs of blocks, such as Compare, are not recorded from the start.
- **An event that carries a number or a boolean** counts as that value until the next event.
- **The graph shows the sources also while the flow is stopped or disabled,** since they go on without it.
- **The links are real all the same.** The inputs of the block have the latest values, as for every other block, and the block does nothing with them.
- **Changing the time does not start the flow again,** since it only matters for what is seen.

### Drawing with D3

- **D3 calculates, and Vue draws.** `d3-scale`, which the Explorer uses already, makes the axes, and `d3-shape` makes the lines and areas. `d3-shape` is new. The package `d3` contains 30 of them, and the rest mostly changes the page by itself or is for maps and networks.
- **What turns history into lines moves from the Explorer to the framework SDK,** such as the times in which nothing is known. The graph in the Explorer and the one in a node then never disagree.

## The block Log

Decided by the owner, 2026-12-28. It is in the category Display, is 480 × 240 pixels when it is new, and shows what scripts write. An event of the output `log` is linked to its call `write`.

```
+----------------------------------------------+
| ≡ Battery log                        [Clear] |
◆ Write                                        |
◆ Clear                                        |
| 14:05:09 Checking 23 devices                 |
| 14:05:09 Front door: 12 %                    |
| 14:05:10 Garden sensor: 84 %                 |
|                              [↓ 3 new lines] |
+----------------------------------------------+
```

| Setting | Is |
| --- | --- |
| Time | None, `14:05:09`, `14:05:09.120`, `2026-12-28 14:05:09.120` in the time zone of the reader, or `2026-12-28T13:05:09.120Z`, which is ISO 8601 in UTC. The second one from the start |
| Lines | How many are kept, from 10 to 5,000. 1,000 from the start |

- **Any event that carries a value can be linked to `write`.** What is not a text is written as JSON. It is a call and not an input, since an input would not notice the same line twice.
- **It follows the end.** Whoever scrolls up stays where they are, and a button says how many new lines there are and leads back to the end.
- **The text can be selected and copied,** so the node is moved by its heading. The wheel scrolls the lines when there are more than there is room for, and Ctrl with the wheel zooms.
- **"Clear" and the call `clear` do the same,** for everybody.
- **The lines belong to the block and not to the page,** so they are the same for everybody, and are also those from when no page was open. They stay when the flow is deployed again, and are gone when F1 or the flow plugin is started again.
- **The flow engine keeps them,** in `kept-lines.ts`, since the thread ends each time the flow is deployed. They are in the debug output `_lines`, which is [on demand](framework-sdk.md#events-and-on-demand-values), so they are never saved and are sent only to those who look at them. Each line has a number, so only new and removed lines are sent, at most ten times a second.
- **A line has at most 1,000 characters,** as in the other log of a script.
- **What `setup` writes** the first time is written before F1 has asked for the log. The engine holds it back until F1 does.

## Blocks from other plugins

Some objects are made for a flow, such as a voice that speaks. The owner looked for them among the blocks, 2026-12-31. A plugin adds an entry there with `NewNodeTemplate` from the flow SDK, in a component that it gives to `fillTemplate` with the type of what is made:

```vue
<NewNodeTemplate title="Text to speech" description="Says a text" category="Audio" :picture="path" :make="makeTextToSpeech" />
```

- **`make` makes the object** when the user clicks the entry or drops it in the flow graph, and returns its `id` and the `name` of the node. The editor then puts it there, as any object. An entry can also return an object that is there already, such as this browser.
- **It can say which ports the node shows** from the start, with `shown` and `hidden`, such as "Say" and not the model. The user can change it as on any node.
- **When it fails,** the flow editor shows the reason.
- **The object belongs to the plugin.** It is not removed with the node, or with a draft that is discarded, so the plugin has a place where it can be removed.
- **One component can have several entries,** and one that has no meaning right now is left out with `v-if`.
- **The component shows nothing.** It exists while the list is there, and only for somebody who can change flows.

## The plugin template

The made-up tank has a node with a body of its own: how full it is, and buttons for the wanted level. It is made by a plugin that knows nothing about the flow editor but its SDK.

## Not in this part

- **Blocks of other plugins that run in the engine.** What they add makes an object of their own.
- **Several values with zoom and events beside them,** which is the history browser.
