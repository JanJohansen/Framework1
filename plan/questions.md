# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### The property editor in the flow editor

Step 7 has three parts. The owner decided the order, 2026-12-25: [the code editor](7.1-code-editor/spec.md), then a graph in a node, as the first example of a node whose look a plugin decides, and then the property editor of the Explorer in the flow editor.

The first two are built, and what they became is in their specs. These are the questions for the third, 7.3. Today, the panel at the right of a flow has the name of a selected device, which of its ports are shown, its look, and a button that leads to the Explorer. The Explorer has the whole device: its values with history, its inputs and calls to try, its configuration and its tags, or the look that a plugin has made for it. That the flow editor gets it through the Explorer SDK is [decided](../docs/architecture.md#when-one-plugin-builds-on-another).

| Question | Suggested answer |
| --- | --- |
| What does the panel show when a device is selected? | What is about the node first, as today: its name, ports and look. Below it is the device itself, just as the Explorer shows it, also with the look of its plugin. It is folded together until it is opened, and F1 remembers that |
| May a device be controlled from there while a flow is being drawn, such as turning on a lamp? | Yes, for those who can do it in the Explorer. It is a good way to try a flow. It happens at once, and is not a part of the drawing, which the panel must say clearly |
| What does it show for a block, such as Compare? | Its settings, as today, and not the object behind it. The button that leads to the Explorer stays, for its history |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
