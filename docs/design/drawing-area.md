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
| Calls the editor for Delete, copy, paste, undo and redo | What is copied, and what a new node is |
| Shows the grid, and the buttons for the zoom | The lists and panels around it |

## Its interface

| Property | Is |
| --- | --- |
| `nodes` | Each with `key`, place, size, whether it can be resized, and its `ends`: `key`, side and place on the node |
| `lines` | Each with `key`, `from` and `to`, which are a node and an end, and a colour |
| `v-model:selected` | The keys of the nodes and lines that are selected |
| `v-model:seen` | The place in the middle and the zoom, for the address |
| `canEdit` | Without it, one can only look and select |
| `whyNot(from, to)` | A reason why two ends cannot be linked, or nothing |

| Event | When |
| --- | --- |
| `change` | Nodes were moved or resized, with all of their new places. It is told once, when the user lets go |
| `link` | A line was drawn between two ends |
| `drop` | Something was dragged in from a list, with its place |
| `command` | A key for remove, copy, paste, undo or redo was pressed |

- **The slot `node` has what is in a node.** The slot `line` is for what is at the middle of a line, such as a value.
- **The area never changes the drawing itself.** It shows what it is given, and tells what the user wants. The undo of the editor then has every change.
- **`createUndo` moves to the SDK too,** as it is.
- **The flow editor looks and works as before.** Its browser tests are the proof, and are not changed for it.
