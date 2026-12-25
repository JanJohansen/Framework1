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

The code editor is built. The [design of node UI](../docs/design/node-ui.md) has the graph, the look of nodes and their size, with what the owner answered 2026-12-25. Before it is built:

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | Is the design right? | Yes |
| 2 | Shall moving a node follow the same grid as resizing it? The dots in the drawing are 20 pixels apart, but nodes move in steps of 10 today | Yes, both in steps of 20, so that edges end at the dots. Nodes that are between the dots stay there until they are moved |
| 3 | What does a graph do with values in different units, such as °C and W? They can share one plot with a scale at each side, or have a plot each | A plot for each unit, below one another, with the same time. With two scales in one plot, lines cross in places that mean nothing |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
