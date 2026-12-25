# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Custom node UI

Step 7 has three parts. The owner decided the order, 2026-12-25: [the code editor](7.1-code-editor/spec.md), then a graph in a node, as the first example of a node whose look a plugin decides, and then the property editor of the Explorer in the flow editor.

The code editor is built. Before the graph in a node is designed:

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | How does a plugin decide what its nodes look like? In the Explorer, a plugin fills [a template](../docs/design/object-ui.md) for a type, as little or as much of it as it likes, and the rest is generic | In the same way. The plugin fills what is inside the node, and the flow editor keeps the frame, the name, the ports and the links, so that all nodes work alike |
| 2 | What is a graph in a flow? It can be a block of its own that values are linked to, or something that any node can show about its own values | A block "Graph", which up to four numbers or booleans are linked to. It is the clearest in a drawing, and changes nothing about other nodes |
| 3 | Where do the values come from? The graph can begin empty when the flow is opened, or show what F1 has recorded | What F1 has recorded, so that there is something to see at once. The inputs of the block are then recorded like other values |
| 4 | Can the user change the size of the node, and how long a time it shows? | Yes, both. The size by dragging a corner, saved in the drawing, and the time in the settings, with one hour from the start |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
