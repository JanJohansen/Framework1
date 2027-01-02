# Flow design

How flows work: what a flow consists of, what runs it, and how it is edited. The owner has decided [the main lines](../../plan/6.1-links/spec.md#decisions), 2026-12-25. The details here were chosen by the assistant while the owner was away. Terms are defined in the [glossary](../../GLOSSARY.md), and [links](protocol.md#links) are a part of the protocol.

## What a flow is

A flow is a live object of the plugin `flow`, such as `flow/evening-lights`, with the type `flow.flow@1`. It holds its **flow graph**: which nodes there are, where they are and how they are linked. There are two of them:

| Output | Is |
| --- | --- |
| `deployed` | The flow graph that runs |
| `draft` | The flow graph that is being edited. It is missing when nothing has been changed since the last deploy |
| `draftVersion` | A number that goes up each time the draft is saved |
| `running` | Whether the flow runs |
| `disabled` | Whether a user has disabled the flow |

```ts
interface FlowGraph {
  nodes: DrawnNode[];
  links: { id: string; from: { node: string; port: string }; to: { node: string; port: string } }[];
}

/** A node that shows an object which exists without the flow, or a block. */
type DrawnNode =
  | (Placed & { object: string; shown?: string[]; described?: ObjectDescription })
  | (Placed & { type: string; settings: Record<string, unknown>; values?: Record<string, unknown> });

interface Placed { id: string; x: number; y: number; width?: number; height?: number; look?: string; name?: string }
```

- A port is written as in an address: `outputs.on`, `inputs.on` or `calls.blink`.
- **`name` of an existing object is what it was called last,** so that a node can be drawn also when the object is gone.
- **`width`, `height` and `look`** are there only when the user has [resized the node](node-ui.md#the-size-of-a-node) or chosen [another look](node-ui.md#which-look-is-shown).
- **`shown` has the ports that the user wants to see on the node,** besides those that are always there. For a block, that can only be `outputs.error`.
- **`described` is what an object was where the flow was [exported](export-and-import.md#devices-that-do-not-exist-here).** It is used while the object does not exist here.
- **`values` has the [default values](script-types.md#default-values) of the inputs,** which are used while nothing is linked to them.

**The flow graph is what is saved, and everything else is made from it.** See [ADR 0013](../decisions/0013-a-flow-is-a-drawing-that-is-deployed.md).

### Calls

| On | Call | Does |
| --- | --- | --- |
| `flow/engine` | `create` | Makes an empty flow with a name, in a folder if one is given, and returns its ID |
| | `addFolder`, `renameFolder`, `removeFolder` | What they say, in [the tree of flows](#the-tree-of-flows) |
| | `moveInTree` | Moves a flow or a folder into a folder or to the top level, before something else there or last |
| | `importFile` | Makes what is in a [file](export-and-import.md#importing) |
| A flow | `saveDraft` | Saves `flowGraph` as the draft. It is refused with a `basedOn` that is not the latest `draftVersion`, so that two browsers cannot overwrite each other |
| | `deploy` | Lets the draft run |
| | `discardDraft` | Goes back to what runs |
| | `restart` | Starts it again, such as after a script has stopped it |
| | `setDisabled` | Stops the flow until it is enabled again |
| | `bringBack`, `keepChange` | Take back or keep [what an agent has deployed](#what-an-agent-deploys) |
| | `rename`, `remove` | What they say. Removing ends everything that the flow has made |

All of them need the [access level](access-control.md#access-levels) Change, since a script can do whatever the computer lets it.

### Deploying

1. The flow graph is checked: every type of block is known, every setting fits, and every link leads to a node that is there. If something is wrong, nothing is changed, and the caller is told.
2. Links and nodes that are not in it any more are removed.
3. New nodes are made, and those that were there keep their values.
4. The thread of the flow starts again with the new flow graph.
5. New links are made. One that was there with the same two ends stays as it is, and so does not repeat what it has carried.

When only something that is seen has changed, such as the place or the size of a node, or the time that a graph shows, nothing is started again.

### Disabling

A disabled flow does nothing, and stays so when F1 is started again. Its nodes have no inputs or calls, and [its links are disabled](protocol.md#links), also those directly between two devices. It can be edited and deployed meanwhile, which starts nothing. When it is enabled, it runs what was deployed last. The nodes have the values that they had, and a link carries the value of a state only if it is another one than it carried last.

### The tree of flows

The user organises the flows in a tree: folders such as Home, with flows and other folders in them. A folder only organises, and does nothing to the flows in it.

- **The tree is the output `tree` of `flow/engine`,** which is persistent. Every browser therefore shows the same one.
- **Every flow is in it.** One that is made without a folder comes last at the top level.
- **Removing a folder** leaves what is in it, in the place where the folder was.
- **The tree is made with [that of the SDK](framework-sdk.md#a-tree-of-folders),** which saved views of history use too.

```ts
type TreeItem =
  | { flow: string }                                     // such as "flow/evening-lights"
  | { folder: string; name: string; items: TreeItem[] } // such as "h1"
```

## What an agent draws

An [AI agent](mcp.md#flows-and-scripts) reads flows and saves drafts with the tools of `flow/mcp-tools`. It can deploy them only with the level [Run](mcp.md#run-and-control). Otherwise, nothing in the home changes before the user has pressed "Deploy".

- **The guide is made from the blocks themselves,** in `agent-guide.ts` of the plugin, so that a new block or setting is in it without anybody having to think of it.
- **An agent writes less than a flow graph has.** A link is a text, such as `motion.outputs.on > wait.inputs.on`. A node that stays as it is needs only its ID, and a block only the settings that change.
- **A new node gets a place by itself,** to the right of what it gets something from. The nodes that are there stay where the user has put them.
- **The tools check more than deploying does:** that the objects are there, that every port of a link exists and fits the other one, and that the code of a script can be read. All that is wrong is said at once. Where the types in a script do not fit is still found only by [the editor](code-editor.md).
- **An agent does not overwrite what somebody has changed meanwhile,** since it says in `basedOn` which version it has read.
- **It reads the errors and the latest lines of the logs.** The engine keeps the last 100 lines of all the scripts of a flow for that, until the flow starts again, so they are there also when a script has stopped the flow. Of a script that writes more than 100 lines in a second, some are left out. Nothing is saved.

### What an agent deploys

When an agent has deployed a flow, or has given its nodes a new version of a script type, the flow says so above the flow graph until an administrator has decided about it, also on a phone.

- **"Restore the previous version" lets the earlier flow graph run again.** It is what ran before the agent began, however many times it has deployed since. It is in the output `deployedByAgent`, and the versions of script types that it needs are kept.
- **"Make it a draft again" is there instead when nothing had run before.** The flow stops, and its flow graph is the draft.
- **"Keep it" forgets the earlier one,** and so does deploying the flow.
- **A draft that the user has begun meanwhile stays.**

## The objects that a flow makes

What a flow makes itself is called a **block**, such as a toggle or a script. Everything in a flow is a node, whether it is a block or an object that exists without the flow.

- **A block is an object,** such as `flow/evening-lights/n3`, with a type such as `flow.toggle@1`. A node for a lamp makes none: it only refers to the lamp.
- **A link is an object,** such as `flow/evening-lights/l5`, with the type `link@1`. The hub carries the data, also between two nodes of the same flow.
- **They are [persistent](core-db.md#what-is-held-and-saved),** with their values, so a toggle knows after a restart whether it was on. A link between two devices works also while the flow plugin is starting.
- **They have the tag `flow`** with the ID of the flow.

## What runs a flow

The plugin server of `flow` is the **flow engine**. It has the connection to F1 and owns all the objects. Each flow that has blocks runs in **a thread of its own** ([ADR 0014](../decisions/0014-each-flow-has-a-thread.md)): the engine passes on what the inputs get and which calls are made, and the thread answers with new values, events, errors and lines of log.

- **A flow that is stopped cleans up first.** That happens when it is deployed again, restarted, disabled or removed. The scripts have one second for it, and what they set still arrives. When F1 itself stops, or when a script has made the flow stop, nothing is cleaned up.
- **The thread notes which node it is about to run.** When it has not answered for 5 seconds, the engine stops it. The flow says which node it was, `running` is false, and its nodes have no inputs or calls until it is deployed or restarted. Other flows notice nothing.
- **A thread that ends by itself** is treated in the same way.
- **Administrators get a [notification](notifications.md)** when a flow has stopped by itself. It ends when the flow runs again, or is disabled or removed.
- **An error in a node** is shown in the output `error` of the node, until the node succeeds the next time.
- **The output `error` can be linked from any node,** since every object has it. A node shows it when it is linked or chosen in “Shown on the node”, and it is not counted among the ports that are hidden. The input `errors` of Send notification takes it.
- **What a stopped flow still does:** links directly between two devices are carried by the hub, and go on.
- **After a restart of F1,** all flows start. Each node begins with the values that it had.

### The blocks that come with it

| Block | Inputs and calls | Outputs | Settings |
| --- | --- | --- | --- |
| Toggle | `toggle`, `turnOn`, `turnOff`, and `on`, which tells it how things really are | `on` | |
| Set value | `send` | `sent`, an event with the value | The type of the value, and the value |
| Compare | `value`, and `check` for a value that comes with an event | `result`, the events `becameTrue` and `becameFalse`, and `matched` and `notMatched` for what was checked | What is compared, how, and with what |
| And, Or | `a`, `b`, … | `result`, `becameTrue`, `becameFalse` | Whether the result is the opposite |
| Delay | `on`, and `pulse`, which makes it true for a while | `on` | How long to wait before it becomes true, and before it becomes false |
| Schedule | | `on`, and the events `started` and `ended` | From, to, and which days |
| Button | `pressed`, and `press`, which presses it for a moment | `pressed`, a state that is true for as long as it is held, and `clicked`, an event each time it is pressed | |
| Slider | `value` | `value` | The lowest and the highest value, the step and the unit |
| Graph | `value1` to `value4` | | How much time |
| Log | `write`, and `clear` | | How the time is written, and how many lines are kept |
| Send notification | `active`, `text`, `errors`, and `send` | `closed`, an event | The title, the text, the severity and who gets it |
| Notifications | | For each severity, how many there are and an event when one arrives, and `list` | Only from one source |
| Script | Those that the user makes | Those that the user makes, and `log` | The ports and the code |

- **Send notification and Notifications** are described with the [notifications](notifications.md#in-flows).
- **Button, Slider, Graph and [Log](node-ui.md#the-block-log)** have [looks of their own](node-ui.md).
- **A click presses the button for 0.2 seconds,** and holding it presses it until it is let go of. It begins when the pointer has been still for 0.2 seconds, since dragging it moves the node and must not press it.
- **Until 2026-12-28, `pressed` was an event.** Flows from before then have it as `clicked`, so they do the same as before. The owner wanted a state.
- **If the page loses its contact with F1 while the button is held,** it stays pressed until somebody presses it again or the flow starts again.
- **A state cannot be linked to a call,** so the events `becameTrue` and `becameFalse` are what a block uses to start something.
- **These events carry whether it is true.** "Became true" carries `true` and "Became false" carries `false`, so they can turn a lamp on and off as well as start something. The same goes for `matched`, `notMatched`, and the events of a schedule.
- **The result when a flow starts is not an event,** so nothing is started just because F1 has been.
- **And and Or were one block until 2026-12-25,** "All or any". A saved flow that has it gets the new ones when the flow engine starts. "None is true" is an Or with the opposite result.
- **And and Or look only at the inputs that are used.** One that has a link but no value yet counts as false. Without any input, the result is false.
- **A text from "set value" also fits a choice** that has it, such as the mode of a heat pump, since the text is known when the flow is drawn.
- **An event that says which button was pressed** goes to `check` of a compare block. The same value twice then counts twice, which it would not at an input.
- **A toggle that is linked back from the lamp** follows it when somebody uses the switch on the wall.
- **The time of a delay is not saved.** After a restart, a delay that was waiting begins again.
- **A schedule that ends before it begins** goes past midnight, and belongs to the day on which it began.

### Inputs that come as they are needed

A block that takes several inputs of the same type begins with few, as the owner decided 2026-12-25. When the last one is taken, by a link or by a default value, another one appears below it.

| Block | From the start | At most |
| --- | --- | --- |
| Graph | 1 | 4 |
| And, Or | 2 | 8 |

- **How many there are is not a setting,** and is not saved. It follows from what is used.
- **An input that is free again stays while a later one is used,** so that the others keep their places, and their colours in a graph.
- **The object of the block has only the inputs that are used.** A free one is seen only in the editor, and makes no difference to what the block does.

### Scripts

The code is TypeScript. It has two lifecycle hooks, as the owner decided 2026-12-25: `setup` runs when the flow starts, and registers handlers and timers. `cleanup` runs when the flow stops, and can be left out. There can be more hooks later.

```ts
let count = 0;

function setup() {
  inputs.temperature.onChange((value) => {
    outputs.tooWarm.value = value > inputs.limit.value;
  });

  calls.reset.onCall(() => {
    count = 0;
    outputs.wasReset.emit("by hand");
    log("Reset");
  });
}

function cleanup() {
  outputs.tooWarm.value = false;
}
```

Every port is an object that is found by its name:

| Port | Read | Write | Follow |
| --- | --- | --- | --- |
| Input | `inputs.limit.value`, which is `undefined` until there is one | | `.onChange(…)` when it gets another value, `.onSet(…)` each time it is set |
| Output that is a state | `outputs.tooWarm.value` | `outputs.tooWarm.value = true` | |
| Output that is an event | | `outputs.wasReset.emit("by hand")` | |
| Call | | | `calls.reset.onCall(…)` |

`log(...)` writes a line in the output `log`, which the editor shows, and which can be linked to the block [Log](node-ui.md#the-block-log). `console.log` does the same.

- **A new script has a template** with one input, one output and both hooks, which works as it is. Below the code are instructions, and a snippet for each port that is inserted with a click. **These texts use the terms of developers,** since only they write scripts.
- **A script can be made a type,** which can then be used in every flow. See [script types](script-types.md).
- **There are [examples](export-and-import.md#importing)** that can be imported.
- **A script can find objects by itself and tell people something,** with `objects` and `notifications`. See the [script API](script-api.md).
- **`onSet` is for an event that is linked to an input,** such as a button that is pressed twice and gives the same text both times.
- **It is written in [an editor](code-editor.md)** that suggests the ports, underlines mistakes, and can be opened in a large window.
- **The functions can be `async`,** and timers such as `setTimeout` can be used. They end when the flow stops.
- **Script-local values,** which are variables outside of the hooks, are reinitialized each time the flow starts. What must last is an output.
- **A value that does not fit its port is refused,** and the error says which. So is a name that no port has, and a port that is used in the wrong way, with what to write instead.
- **When the flow starts, the inputs have their latest values,** but the functions run only when something new comes. What shall be right from the start is set in `setup`.
- **The code outside of the hooks** runs before `setup`.
- **An error says on which line it was.**
- **It controls the rest of F1 only through its ports,** so the flow graph shows what it affects. What it finds with `objects` can only be read. This is not a protection: the code can use everything in Bun, such as files and the network.

## The flow editor

The editor is the view of the plugin. Each flow has a web address of its own, such as `#/flow/evening-lights`, and without one the flow that was open last in the browser opens. After the flow comes what is seen of it, such as `#/flow/kitchen:selected=n1,l2:tab=about:seen=120,-80,75`: the selected nodes and links, the open tab of the panel, and the place in the flow graph that is in the middle, with the zoom in percent. With `:window=large`, the selected script is open in the [large window](code-editor.md#two-places-for-the-same-code). The back button returns to all of it after a link in About has led to another place. The entry in the [navigation](main-frame.md) has the number of flows that have stopped.

```
+----------------------+--------------------------------------+-----------+
| Flows Blocks Objects |  Evening lights  Deploy  Undo  Redo  | Settings  |
| Search flows         |                                      | of what   |
| [+ New flow] [Fo]    |  [Switch]◆- - -■[Toggle]●-----●[Lamp]| is        |
| ▾ Home               |                                      | selected  |
|   ▾ Office           |                                      |           |
|       Evening lights |                                      |           |
|   ▸ Garden           |                         − 100% + ⛶   |           |
+----------------------+--------------------------------------+-----------+
```

The panel on the left has three tabs, as the owner decided 2026-12-25, each with a search of its own:

- **Flows** has [the tree](#the-tree-of-flows). Flows and folders are moved by dragging them, or step by step from their menus, which also have rename and remove. A button on each flow disables and enables it. What is wrong with a flow, or that it is disabled, is shown beside it.
- **Blocks** has them in **categories** such as Logic and Time. Other plugins can [add to them](node-ui.md#blocks-from-other-plugins), as Speech does in Audio. A button collapses and expands them all. The provider of a block decides its category. F1 suggests names, so that two plugins do not write "Audio" and "Sound", but a plugin can have its own. The [script types](script-types.md) are here too, in the categories that the user has given them, with a button that shows where each is used.
- **Objects** has all the objects that exist, divided by [a tag](framework-sdk.md#tags), such as the room, by type, plugin or nothing. Those without the tag come last.

The page opens the flow that was open last. When there is none, it shows all flows with how each is, those that have stopped first.

"Discard" and "Deploy" are only there while the flow graph is not what runs. Undo and Redo come after them, so that these never move.

The browser remembers how the objects are divided, and which folders and groups are open. A search opens all that have something in them.


- **Blocks and objects are added** by dragging them from the left, or by clicking them, which puts them in the middle.
- **A link is made** by dragging from a port to another, in either direction, or with a click on each. A port can also be chosen with the keyboard. While that goes on, **the ports that match light up** and grow, and all others are dimmed, as in the [drawings of the owner](../architecture.md#look-of-the-flow-editor). The reason why a port does not match is shown when the pointer is over it. Near a port that matches, the link jumps to it. Over "10 more", the node shows its other ports.
- **A link of a state to an input that already follows a state replaces it.**
- **A device can be [replaced](export-and-import.md#replacing-a-device) by another one,** and its links follow.
- **Flows and folders are [exported and imported](export-and-import.md)** from the menus in the tree.
- **What is selected can be removed** with Delete. Ctrl+Z and Ctrl+Y undo and redo. Ctrl+C and Ctrl+V copy. Shift selects several, and so does dragging over them on the background with Shift held down. The arrow keys move what is selected, and with Alt they change its size. The keys work wherever one was last in the editor, except in a field where something is written.
- **Nodes are resized** by dragging an edge or the corner. Places and sizes are in steps of 20 pixels, as the dots. See [the size of a node](node-ui.md#the-size-of-a-node).
- **The view is moved** by dragging the background, and is zoomed with the wheel or with two fingers. There are buttons to zoom in and out, to show all, and to go back to 100 %.
- **Everything is saved as a draft** half a second after the last change, and when the user leaves. The bar says that there are changes that are not deployed, and has buttons to deploy and to discard them.
- **A draft that is changed in another window** is shown at once, with a message. When both change it at the same moment, the one that was saved first stays.
- **A setting that no longer fits is left out,** such as the number to compare with when the node is to compare a text. A link follows a port of a script that gets another name, and is removed with a port that is.
- **Live values are shown** beside the ports, for what runs. A link lights up when it carries something, and is red when it cannot, with the reason.
- **A node of an existing object** shows its main ports, those that are linked, and those that the user has chosen. The main ports are those that its shared types describe, or the first three of each side when there are none. A button shows the rest.
- **Any port can be hidden,** also a main one, and on a block as well as on a device, so that a flow looks simpler. The panel on the right has all of them to choose from. One with a link cannot be hidden, since the link must end somewhere. What the user has hidden is not counted in "10 more". One button hides all without a link, and another brings back those that the node shows by itself.
- **"Hide unlinked ports" at the flow graph** hides every port without a link on all nodes, whatever has been chosen for each. Turned off, each node shows its own choice again. It is saved with the flow, as the owner decided 2026-12-26, so it is the same in every browser, can be undone, and comes along in an exported file. As with a node that is moved, the flow is then "Not deployed", but it does not start again when it is deployed.
- **On the right is what is selected.** Its name is the headline, and a small pencil beside it turns it into a field. Below it is what the node is, such as "Room light, version 2" or "Light, Kitchen". The rest is in tabs, as the owner decided 2026-12-26:

  | Selected | Tabs |
  | --- | --- |
  | A device | **Control** has its ports, **Node** what the node shows, and **About** the rest of the object: facts, tags, links and configuration |
  | A block | **Settings** has the settings and the default values of its inputs, and **Node** what the node shows |
  | A script | **Script** has its ports, default values and code, and then there are **Node** and **Log** |

- **The tab "Node" has a table of the ports,** with a checkbox to the left that shows the input on the node, and one to the right for the output. An input and an output with the same name share a row. Its heading has the buttons that hide all without a link and that go back to the usual ones. The look is a section below it.
- **What removes or replaces the node is at the bottom,** apart from everything else, with the button that leads to the Explorer.
- **Control and About are [the object as the Explorer shows it](explorer.md#in-other-plugins),** so a lamp can be turned on to try a flow, and its configuration changed. What is done there happens at once and is not a part of the flow graph. A click on a value opens its history. A click on a link in About shows it where it is drawn, in whichever flow that is, selected and with both of its nodes in view.
- **For a link, the panel says** where it goes from and to, and what it carried last. While nothing is selected, it is the flow: its name, whether it runs, and a list of all that is wrong in it.
- **The settings of a block are arranged by what they mean.** `width` of a setting is `half` or `third` when it is to be beside others, such as the lowest value, the highest value and the step of a slider.
- **The log of a script** is in its tab, from when the script was selected. What `setup` writes when the flow is deployed or started again is in it too.
- **On a phone, or with a role that may not change flows,** one can look and move around, but not change anything. The left panel then has only the flows.
- **The editor is made without a graph library.** Links are drawn with SVG, below nodes that are ordinary HTML.

What a plugin can decide about its own nodes is in the [node UI design](node-ui.md).

## Which ports can be linked

The rule is one function in the framework SDK, `whyNotLinked`, which both the hub and the editor use. It returns the reason in words, or nothing.

| Output | Input | Can be linked when |
| --- | --- | --- |
| State | State | The value types match |
| Event | State | The event carries a value, and the value types match. Each time counts, also with the same value |
| Event | Call | The call needs no arguments, or its only required argument matches the value, or the value is a record with all that are required |
| State | Call | Never |

Two value types match when they are of the same standard type, and:

- **Numbers** have the same unit, or one of them has none. The limits can differ, and a value outside those of the input is refused when it comes.
- **A choice** can go to another choice that has all its values, and to a text.
- **Lists and records** match in what they contain.
- **A value type of a plugin** counts as what it is based on.
- **Plain data** (`json@1`) as an input takes everything but sound, video and bytes. As an output, it fits only another one of the same type, since nobody knows what comes.

Nothing is converted on the way. A node in between does that where it can be seen.
