# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Is what is called an agent and a harness right? A harness is the program, such as Pi, and an agent is one that it runs, with a model, a folder and a task | [The orchestrator](../docs/design/orchestrator.md) | Yes. The agents are then the objects that one sees, and each harness is a plugin |
| What may an agent do without asking? Pi asks about nothing by itself | [The orchestrator](../docs/design/orchestrator.md) | A level for each agent, and at first Usual: it asks before each command, and before changes outside its folder. Workers never get a freer level than their leader |
| How far may a leader go by itself? | [The orchestrator](../docs/design/orchestrator.md) | At most 4 workers at once, no workers of workers, and it is stopped at an amount of tokens that is chosen when it is started |
| Do the workers share a folder, or does each get its own copy of the project? | [The orchestrator](../docs/design/orchestrator.md) | A git worktree for each that changes files, so that they do not disturb each other. The leader brings the work together |
| Which local models are used, and through what: Ollama, LM Studio or something else? | [The orchestrator](../docs/design/orchestrator.md) | Whatever Pi is already set up with, since F1 asks Pi which models there are |
| What is the app called? | [The orchestrator](../docs/design/orchestrator.md) | Agents 1 as a working title, like Home 1, and `orchestrator` in code |
| Is a prototype of the overview made first, with made-up agents and two or three ways to show them? | [The orchestrator](../docs/design/orchestrator.md) | Yes, since what is seen is the focus |
| How do the browser tests leave the computer usable? The owner found, 2026-12-29, that they are what makes it sluggish. `bun run load` did not show it, since it runs one browser part and `verify` runs four at once: gentle took 1.7 times as long, and the processor was used 24 to 36 % as usual and 19 to 27 % gently. A trial with one part showed that Edge undoes our low priority: its renderers set themselves to normal and its GPU process to above normal. Only the limit to half of the threads holds. That this is the cause is likely, but not proven | The owner decides | Windows is made to hold the low priority also for Edge, with a job object, and `verify` runs two browser parts at once instead of four. Measured with four and with two, before and after, when the owner says that the computer is free. The other tests stay as they are |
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
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |
| How do packages in several repos find each other, during development and when an app is made? | The repo is divided | Trial with a workspace in VS Code, links between folders and published packages |

What has been investigated is in the [research](../docs/research/README.md).
