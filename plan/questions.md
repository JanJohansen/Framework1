# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| May Unsloth load another model when F1 asks for it? The setting is "Switch model by request", under Settings > API, and it is off | The comparison in [ticket 02](14.1-the-orchestrator/tickets/02-a-prototype-of-the-simple-harness.md) | Yes. Otherwise the owner loads Muse-Glimmer by hand for the comparison, and all agents share the model that is loaded |
| Is Manual or Accept edits the mode that an agent begins with? | The [design is corrected](../docs/design/orchestrator.md#in-which-order) | The owner tries both in [ticket 02](14.1-the-orchestrator/tickets/02-a-prototype-of-the-simple-harness.md). Accept edits for a developer in a folder of its own, since Git can undo what it does |
| Does the owner approve each task, or the user request as a whole when all of its tasks are done? | [The team for software](../docs/design/orchestrator.md#in-which-order) | Each task at first, as now, and the user request is then finished by itself. Approving only the whole is less work, and can be chosen when the tester is trusted |
| When does the mode Auto come? | [The orchestrator](../docs/design/orchestrator.md) | After Manual, Accept edits and Plan. It needs a second model that judges each command, and it is tried first whether a local one does it well enough |
| Which parts of the [layout as a studio](14.1-the-orchestrator/tickets/04-a-layout-as-a-studio.md) does the owner want? A friend of the owner proposed it, 2026-12-30 | The views of the [orchestrator](../docs/design/orchestrator.md#what-is-seen) are made for real | An overview of all teams, and a group for configuration, in the main frame of F1. No pages of their own for messages, executions, workflows and objects, which the debugger, the board and the Explorer show |
| Does the Explorer show which plugin a type belongs to? F1 owns every type, so that it can be understood when its plugin is gone, and the filter for F1 therefore shows types such as Siren and TeamSpeak server. The owner found it confusing, 2026-12-29 | Nothing | Yes. F1 stays the owner, and the facts of a type say "Belongs to: TeamSpeak", or that it is shared. The filter counts a type of a plugin under that plugin |
| What may a script that is allowed to modify objects change? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | What a user who is not an administrator can on the page: inputs, and calls that are not for administrators. No configuration, no tags, and nothing is removed |
| Does a node keep that permission when it gets a new version of its script type? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | Yes when a user chooses the version, and no when an agent does |
| May such a script modify an object with the tag `protected`? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | Yes. Agents then cannot control a node that has the permission, or anything that leads to it, since they could reach the object through it |
| Does a subscription get `onSet` too, which is called each time a value is set, also to what it already is? The inputs of a script have it. For a subscription, F1 would have to send messages about values that have not changed | Nothing | No. `onChange` of the whole output, such as `hue/lamp-3:outputs.on`, is already called each time, since the output then has a new time |
| Does a card type from a plugin reuse the way of the node UI, with a small template of its own, instead of the template of nodes? | [Card types from plugins](../docs/design/card-types.md) | Yes. The way is the same, and nodes have ports and links that such a card has not |
| Does the right panel make the editor from the settings, so that a plugin only makes one when it needs more? | [Card types from plugins](../docs/design/card-types.md) | Yes, both |
| Are the heading and the page link moved to the same way? | [Card types from plugins](../docs/design/card-types.md) | Yes. The group stays built in, until a plugin wants to make something like it |
| Which card is the first new one? | [Card types from plugins](../docs/design/card-types.md) | A clock, in the plugin template or as a real one. A picture or a camera is already among what the owner wants later |
| Which plugins do agents not see, since what they read is sent to an AI service? | Nothing. The owner blocks nothing at first, 2026-12-27 | A list that an administrator chooses, empty from the start |
| Who may see and change which dashboards? Until then, everybody sees them and administrators change them | After the first dashboards | Together with the next question |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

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
