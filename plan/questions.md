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

Before [ticket 18](14.1-the-orchestrator/tickets/18-the-graph-as-an-editor.md) of Agents 1. Asked 2026-12-30.

| Question | Suggested answer |
| --- | --- |
| Where is a team drawn? A team definition is what teams are made from, and is only a list of texts under Configuration today | The definition is drawn there, with a button Save, and one can undo. The graph of a team that works stays as it is, to look at, with a link to its definition |
| What happens to teams that were made from a definition that is changed? Today it cannot be changed while a team uses it | Each team keeps the plan that it was made with, and a button on the team updates it. It can be used when the team has no open tasks, so that nothing is disturbed |
| Is each agent a node, or each place, such as "Developer × 2"? | Each place in the editor, with the number on it. The graph of a team that works still shows each agent |
| Are the columns of the board changed there too? An agent without a column can only be asked, and gets no tasks | Yes, as a list below the graph. A new place is offered a column of its own |
| Does the drawing area of the flow editor move to the SDK, or does the new editor use a library? The UI is to be refactored later, probably with a library | It moves, with moving, zooming, selecting, drawing lines and undoing. Both editors then use one interface, behind which a library can be put later |

### From the review of Agents 1

Asked 2026-12-30.

| Question | Suggested answer |
| --- | --- |
| Is there one button that stops all teams? Each team has its own today, while the design can be read as one for all | Yes, in the overview, besides that of each team |
| When a person lets several stopped tasks go on, all of them work at once, also above the limit of 4 agents. The owner has agreed to one more than the limit. What happens to the rest? | They wait for their turn |
| An agent stops and asks after 40 requests to the model for one message. It was never agreed, and can stop a large task early | It stays, as a setting |
| Every approved client can read what agents say and do, and not only administrators | Accepted until it is decided who may do what, which is number 1 in [Later](README.md#later) |
| What is a word for "a task or a user request"? The code says "job", which our own glossary says not to use | Assignment |
| The project manager begins in the mode Plan, while the design says Manual for all but developers | Plan, since it never changes files |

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
