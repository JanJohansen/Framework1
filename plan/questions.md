# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Replacing devices

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | The owner wrote "a replace button for all objects of the same type". It was built as [a button on every device in a flow](../docs/design/export-and-import.md#replacing-a-device), which lists the devices of the same type first. Should it also be possible to replace a device in all flows at once, such as when a lamp breaks? | Yes, as a choice in the same window: "Also in 3 other flows". Those flows get the change in their drafts, and the user deploys them |

### Custom node UI

Before step 7 is designed:

| # | Question | Suggested answer |
| --- | --- | --- |
| 2 | Which of the three comes first: a code editor for scripts, a graph in a node, or the property editor of the Explorer in the flow editor? | The code editor, since scripts are written in a plain text box today. The graph is then the first example of a node whose look a plugin decides |
| 3 | May the code editor use a library, which is a new dependency? One that knows TypeScript and suggests the ports while one writes is far too large to make ourselves | Yes, after a short investigation that compares Monaco, which is the editor in VS Code, with CodeMirror, which is much smaller. It is loaded only when a script is opened |
| 4 | Should the code be edited in the panel on the right, or in a large window? | Both: the panel as today, with a button that opens a large window |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
