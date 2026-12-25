# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### The second round of the flows

From what the owner said after trying them, 2026-12-25. Each ticket has the whole proposal.

| Question | Before | Suggested answer |
| --- | --- | --- |
| How is a script written? | [6.2 ticket 06](6.2-flow-engine/tickets/06-writing-scripts.md) | `inputs.name.onChange(…)`, `inputs.name.value` and `outputs.name.value = …`. The owner will give more examples |
| What may an input for a state take? | [6.1 ticket 05](6.1-links/tickets/05-values-from-events.md) | Every state, and every event that carries a value. The ready-made events get one |
| Are on/off and true/false one type or two? | [6.3 ticket 07](6.3-flow-editor/tickets/07-true-and-false.md) | One, shown as true and false |
| How does the tree of flows work? | [6.3 ticket 05](6.3-flow-editor/tickets/05-a-tree-of-flows.md) | Headings that only organise, the same in every browser, in the order that the user gives them |
| How are nodes and objects divided? | [6.3 ticket 06](6.3-flow-editor/tickets/06-nodes-in-categories.md) | Nodes by the category from their plugin. Objects by room at first, or by type, plugin or nothing |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a ring, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
