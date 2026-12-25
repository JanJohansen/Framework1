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

Step 7 begins with the code editor. The owner agreed, 2026-12-25:

- **The code editor comes first,** then a graph in a node, as the first example of a node whose look a plugin decides, and then the property editor of the Explorer in the flow editor.
- **It uses Monaco,** the editor in VS Code, which is loaded only when a script is opened. It was [compared with CodeMirror](../docs/research/code-editor.md).
- **A flow may be deployed when the editor has underlined a mistake in a script.** The mistake is shown at the node and in the list of problems of the flow, but does not stop anybody.
- **The code is edited in the panel on the right, as today, and in a large window** that a button opens. It has the ports on the left, the code in the middle and the log on the right, so that a wide screen shows both the code and the log.

The [code editor is designed](../docs/design/code-editor.md). Before it is built, the owner confirms the design, and answers:

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | May mistakes be shown only for scripts that have been opened since the page was loaded? The checker comes with the editor, which is loaded when a script is opened. To know about all scripts, 2.8 MB would be loaded with every flow that has one | Yes. A script is opened when it is written, and errors when it runs are shown in any case |
| 2 | Is there a "Deploy" button in the large window too? It deploys the whole flow, also what has been changed in other nodes | Yes. Otherwise the window must be closed each time a change is tried |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
