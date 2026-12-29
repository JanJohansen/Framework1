# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Is the [structure](../docs/design/orchestrator.md#the-structure) drawn as the owner means it: the orchestrator owns harness instances, which own agent instances? | [The orchestrator](../docs/design/orchestrator.md) | Yes. It is drawn from the owner's own words, 2026-12-29 |
| Does one harness instance run several agents, or does each agent have its own? | [The orchestrator](../docs/design/orchestrator.md) | Several: one harness instance of each type for a team. Pi still runs each agent as a program of its own, so one that crashes does not stop the others |
| What happens to an agent that is to have another harness? | [The orchestrator](../docs/design/orchestrator.md) | The orchestrator ends it, and the other harness instance makes a new one with the same name, from the same definition. The tasks and the log belong to the team, so they stay |
| Is the library `@anthropic-ai/sandbox-runtime` used for the fence, with Agents 1 in Ubuntu in WSL at first? | [The orchestrator](../docs/design/orchestrator.md) | Yes, and it is tried first whether Windows programs can still be started from inside. It is a new dependency, and a research preview |
| Which model in Unsloth is used first? | [The orchestrator](../docs/design/orchestrator.md) | The one that the owner finds best at using tools, since an agent does nothing without them |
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
