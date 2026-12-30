# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may see and change which dashboards? Until then, everybody sees them and administrators change them | After the first dashboards | Together with the next question |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### The graph as an editor

Before [ticket 18](14.1-the-orchestrator/tickets/18-the-graph-as-an-editor.md) of Agents 1. Asked 2026-12-30, after the owner had answered the first ones.

| Question | Suggested answer |
| --- | --- |
| Two developers are two nodes. Do they each have lines of their own, so that they can differ, such as Developer 1 with another tester to ask? | Yes. A second developer is made by copying the first, with the same lines and columns, so that nothing has to be drawn twice |
| Is the rest of the [editor of a team](../docs/design/orchestrator.md#the-editor-of-a-team) right, and the [drawing area](../docs/design/drawing-area.md) that both editors use? | Yes |

### The new UI

What is number 31 in [Later](README.md#later). Asked 2026-12-30.

| Question | Suggested answer |
| --- | --- |
| Does it come before or after the graph as an editor? | After. The drawing area does not depend on it, and the editor uses the controls that F1 provides, which are then changed in one place |
| What is a theme? Today, one can choose dark or light, and each app has a look of its own | A set of colours, corners, spacing and font that each person chooses for their browser, in dark and in light. An app says which one it begins with |
| How is the library chosen? The owner chose none 2026-12-24, after a [comparison with Reka UI](5.5-the-look-of-the-ui/spec.md#what-the-prototypes-showed) in which the difference was too small. The wish is another now | New research, and then the same real pages of F1 with two or three libraries, to choose from by looking |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done when a model for agents and one for speech do not fit on the graphics card at once? | Speech in the [orchestrator](../docs/design/orchestrator.md#speech) | Measurement with the real models. Text to speech can use the processor instead, with Pocket TTS |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |
| How do packages in several repos find each other, during development and when an app is made? | The repo is divided | Trial with a workspace in VS Code, links between folders and published packages |

What has been investigated is in the [research](../docs/research/README.md).
