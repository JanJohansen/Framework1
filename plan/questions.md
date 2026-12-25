# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Export and import

The owner has agreed on most of it, and it is in the [design](../docs/design/export-and-import.md). Open before part 6.5 is built:

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | The owner asked for ideas for devices that do not exist where a flow is imported. Drawing all links again would be too much work. Is it right that [a missing device is replaced as a whole](../docs/design/export-and-import.md#devices-that-do-not-exist-here), and its links follow? | Yes. The flow is imported whole, with the missing devices as marked nodes that keep their ports and links. "Replace" on such a node moves all its links to another device. The import offers the same for all of them at once, with suggestions. "Replace" can then also be used when a lamp breaks |
| 2 | The owner would like to export everything as a kind of backup. Is that all flows, folders and script types? | Yes, as one file of the same kind. The rest of F1, such as approved clients, configuration, user tags and history, is in its database. A backup of that is another task, which is in [Next](README.md#next) |

### Default values

| # | Question | Before | Suggested answer |
| --- | --- | --- | --- |
| 3 | The owner wrote "default values for inputs and outputs". Inputs have them. Should the outputs of a script have them too? | Nothing | No. An output with a default [looks like a real value](../docs/architecture.md#value-types) that nobody has set. A script can set its outputs in `setup` |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
