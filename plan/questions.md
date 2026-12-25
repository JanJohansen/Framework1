# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Script types

The design is in [script types](../docs/design/script-types.md), and is to be confirmed by the owner. One question is left:

**What is everything under the tab Nodes called?** The owner has said, 2026-12-25, that a node is everything that goes into a flow: also an object such as a lamp, a script, and later a flow inside another one. The things that a flow makes itself, for logic, time, values, scripts and whatever comes, therefore need a name of their own. "Operator" is perhaps too narrow.

| Name | For | Against |
| --- | --- | --- |
| **Block** (suggested) | A building block can do anything: decide, wait, show a graph, play a sound, ask an AI, or hold a whole flow. The tabs become Flows, Blocks and Objects. Known from other visual tools | None found |
| Operator | Suits logic and values | Too narrow for a display, an AI or a flow in a flow |
| Function | Known to developers | Suggests something that takes values and gives a result, and scripts contain functions |
| Component | Broad | Already means a part of the UI in the code |
| Module | Broad, and known from synthesizers | Already means a part of the code |

### Export and import

From the owner, 2026-12-25: a flow can be exported and imported somewhere else, and so can the scripts that users have made. A flow can be exported with the types that it uses, as an option. The files are JSON. The rest is not decided:

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | What can be exported? | A flow, a folder with everything in it, or a script type, each as one file |
| 2 | Are the script types that a flow uses included? | It is a choice that is on from the start. Without them, the import says which ones are missing |
| 3 | The devices have other IDs in another home. What happens to their nodes? | The import lists the devices in the file, and the user chooses one of their own for each. F1 suggests one with the same ID, or else with the same name. One without an answer is shown as missing, and can be replaced later |
| 4 | What if there is a type with the same name already? | If it is the same, it is used. If not, the user chooses between a new version of it and a type with another name |
| 5 | Can an import change or start something? | No. It makes a new flow that is not deployed. The page says that scripts can do whatever the computer lets them, so the user looks at them first |
| 6 | Are current values and history included? | No, only what the user has made |
| 7 | When is it built? | As 6.5, right after the script types, since the files contain types and versions |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
