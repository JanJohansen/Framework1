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

What is agreed is in [the spec of 6.4](6.4-script-types/spec.md). These are left:

| # | Question | Suggested answer |
| --- | --- | --- |
| T1 | A type "Timed light" is used in the hallway and in the bathroom. The light shall stay on for 5 minutes in one and 10 in the other. Where does the user write that? | On the node: an input that nothing is linked to has a field in the panel, where a fixed value is written. The type gives the value that a new node begins with. Then no second type and no extra node is needed for a number. It would work for the inputs of all nodes |
| T2 | When a port gets another name, is the code changed too, from `inputs.old` to `inputs.new`? | Yes, and undo takes it back |
| T3 | What if a flow that gets the new version has changes that are not deployed? | The node is updated both in what runs and in the draft, so that the other changes are not deployed with it |
| T4 | [The version of other types](../docs/architecture.md#types) goes up only when a change breaks something. Is that so here? | No. Each press of the button gives a new number, since the user must be able to see which code runs |
| T5 | When is an old version removed? | By itself, when no drawing has it and it is not the latest |
| T6 | Two nodes of version 3 are both changed. "Update type" is pressed in the first, which makes version 4. What happens in the second, whose changes do not include those of the first? | The page says that there is a newer version. The user chooses between making version 5 from this node, without what version 4 changed, making a new type of it, and discarding the changes. Nothing is merged. A changed node is marked as changed, and can also become a script that belongs only to its flow |

### Export and import

From the owner, 2026-12-25: a flow can be exported and imported somewhere else, and so can the scripts that users have made. A flow can be exported with the types that it uses, as an option. The files are JSON. The rest is not decided:

| # | Question | Suggested answer |
| --- | --- | --- |
| E1 | What can be exported? | A flow, a folder with everything in it, or a script type, each as one file |
| E2 | Are the script types that a flow uses included? | It is a choice that is on from the start. Without them, the import says which ones are missing |
| E3 | The devices have other IDs in another home. What happens to their nodes? | The import lists the devices in the file, and the user chooses one of their own for each. F1 suggests one with the same ID, or else with the same name. One without an answer is shown as missing, and can be replaced later |
| E4 | What if there is a type with the same name already? | If it is the same, it is used. If not, the user chooses between a new version of it and a type with another name |
| E5 | Can an import change or start something? | No. It makes a new flow that is not deployed. The page says that scripts can do whatever the computer lets them, so the user looks at them first |
| E6 | Are current values and history included? | No, only what the user has made |
| E7 | What are they called? The owner is not sure about "custom" | "Script type" for what a user makes, and "node type" for everything under Nodes, wherever it comes from |
| E8 | When is it built? | As 6.5, right after the script types, since the files contain types and versions |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
