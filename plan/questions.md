# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Does a card type from a plugin reuse the way of the node UI, with a small template of its own, instead of the template of nodes? | [Card types from plugins](../docs/design/card-types.md) | Yes. The way is the same, and nodes have ports and links that such a card has not |
| Does the right panel make the editor from the settings, so that a plugin only makes one when it needs more? | [Card types from plugins](../docs/design/card-types.md) | Yes, both |
| Are the heading and the page link moved to the same way? | [Card types from plugins](../docs/design/card-types.md) | Yes. The group stays built in, until a plugin wants to make something like it |
| Which card is the first new one? | [Card types from plugins](../docs/design/card-types.md) | A clock, in the demo plugin or as a real one. A picture or a camera is already among what the owner wants later |
| What is in the first version for agents? | [Agents](../docs/design/agents.md) | Looking at everything, and making dashboards, flows and scripts, in that order |
| What may an agent do from the start: Look, Make, Run or Control? | [Agents](../docs/design/agents.md) | Make. It prepares drafts, and the owner deploys them. Dashboards change at once, with one step back |
| Is each agent a client of its own, approved as an administrator in Admin, with its access limited by the plugin? | [Agents](../docs/design/agents.md) | Yes. The core needs no change, and each agent can be shut out alone |
| Does each plugin tell about its own tools for agents, instead of the plugin for agents knowing flows and dashboards? | [Agents](../docs/design/agents.md) | Yes. It is a little more work now, and new plugins then need no change elsewhere |
| From where can an agent connect? | [Agents](../docs/design/agents.md) | Only from the computer that runs F1. The home network can be a setting later |
| May F1 use the official MCP library, `@modelcontextprotocol/server`, which brings `zod`? | [Agents](../docs/design/agents.md) | Yes |
| Which plugins do agents not see, since what they read is sent to an AI service? | [Agents](../docs/design/agents.md) | TeamSpeak, since it has names of people |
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

What has been investigated is in the [research](../docs/research/README.md).
