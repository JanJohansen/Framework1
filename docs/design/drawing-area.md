# Drawing area design

What the [flow editor](flows.md#the-flow-editor) and the [editor of a team](orchestrator.md#the-editor-of-a-team) have in common. The owner decided 2026-12-30 that it is reused, and that both editors use one interface. No library is used for it. The owner agreed the same day that the rest is built and tried.

## Where it is

**It is a control of the common look, `DrawingArea` from `@f1/sdk/vue`.** As with `TreeControl`, the SDK has only the name, and the page provides the component. There is then one drawing area for all plugins, a change reaches all of them at once, and what is behind the name can be replaced.

## What it does, and what it leaves to the editor

| The drawing area | The editor that uses it |
| --- | --- |
| Moves and zooms the view, with the mouse, two fingers and the keys | What a node and a line mean |
| Selects one or several nodes and lines | What a node looks like, in a slot |
| Moves nodes in steps of 20 pixels, and resizes those that may be | Which ends can be linked, and why not |
| Draws lines, lights up the ends that match, and jumps to the nearest one | What is saved, and when |
| Asks the editor for Delete, copy, paste, undo and redo | What is copied, and what a new node is |
| Shows the grid, and the buttons for the zoom | The lists and panels around it |

## Its interface

It has two parts, since an editor needs to know what is seen too, such as for the address and to put something new where the user looks.

**`useDrawingView` makes a `DrawingView`,** which the editor keeps and gives to its drawing area. It gets four functions:

| Function | Says |
| --- | --- |
| `nodes()` | The nodes, each with an ID, a title, a place, a size and its ports, which say where lines end |
| `isReady()` | Whether it is known what there is, so that all of it can be shown |
| `whyNot(first, second)` | Why two ports cannot be linked, in words, or nothing |
| `link(first, second)` | A line was drawn between them |

It has the camera, the line that is being drawn, and functions such as `see`, `show`, `showAll`, `zoomBy` and `middle`.

**`DrawingArea` shows it:**

| Property or slot | Is |
| --- | --- |
| `view`, `label` | The view, and what the drawing is |
| `lines` | Each with an ID, its two ends, a colour and a style. One with a `problem` is red, and one lights up when its `carriedAt` changes, or for as long as `isActive` is true. The styles are `solid`, `thick`, `dashed` and `dotted` |
| `regions` | Titled boxes behind the nodes, each with an ID and a place, such as the runtime boundaries of the [audio overview](sound-overview.md). They cannot be selected |
| `v-model:selected` | The IDs of the nodes and lines that are selected |
| `canEdit` | Without it, one can only look and select |
| `actions` | What the area asks for: `move`, `resize`, `letGo`, `moveBy`, `removeSelected`, `undo`, `redo` and others that can be left out, such as `copy`, `paste` and `drop` |
| `emptyText` | What is said while there are no nodes |
| The slot `node` | What is in the frame of a node. What has `data-port` in it is where a line begins |
| The slot `corner` | More boxes beside the buttons for the zoom |

- **The area never changes the drawing itself.** It shows what it is given, and asks for what the user wants. The undo of the editor then has every change.
- **What is held is only shown.** `move` and `resize` are asked for all the time while the user holds something, and `letGo` makes it one change.
- **The keys work for the whole plugin that the drawing belongs to,** also in its panels. A field and what has `data-own-keys` keep theirs.
- **`createUndo` is in `@f1/sdk/vue` too,** and so are the functions for places, such as `freePlace`.
- **The flow editor looks and works as before.** Its browser tests are the proof, and were not changed for it.
