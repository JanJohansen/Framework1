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

From the owner, 2026-12-25: a script should be a type that can be used in many places in different flows. Editing the type makes a new version of it, and the user can then update all nodes that have an earlier version. The owner wants to discuss it. Nothing here is decided.

**How it could work.** A script type is an object that is saved in F1, with a name, a category, ports and code. It is listed under Nodes like the ready-made ones. A node in a drawing only says which type and version it is, such as `script.room-light@3`, and has its own values for the inputs. A version never changes, so a flow goes on exactly as it is until somebody updates it.

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | Is every script a type from the start? | No. A new script belongs to its flow, as today, and a button makes it a type. Otherwise the list fills up with scripts that are used once |
| 2 | When does editing make a new version? | When the user publishes. Until then it is a draft, as for a flow. A version for each change that is saved would be too many |
| 3 | How is a draft tried before it is published? | It runs in the node where the editing was started, once that flow is deployed. All others keep their version |
| 4 | What happens to the nodes with an earlier version? | After publishing, a list shows them all, by flow, each with a checkbox that is on. "Update" changes the chosen ones and restarts their flows. The others show that there is a newer version, and can be updated later |
| 5 | What if a port is gone or has another value type in the new version? | The list says which links would be lost, and those nodes are not chosen from the start |
| 6 | What if a flow has changes that are not deployed? | The node is updated both in what runs and in the draft, so that the other changes of the draft are not deployed with it |
| 7 | How do two nodes of one type differ, such as 5 minutes in one room and 10 in another? | An input that nothing is linked to can be given a value on the node, and the type has the default. This is already wished for in [the plan](README.md#next), and would be a part of this |
| 8 | Does the number mean the same as for other types? [Their version](../docs/architecture.md#types) goes up only when a change breaks something | No. Every published script gets a new number, since the user must be able to see and choose which code runs. This difference must be written down |
| 9 | When is a version removed? | By itself, when no drawing has it and it is not the latest |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
