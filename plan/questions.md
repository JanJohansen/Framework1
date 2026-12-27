# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How does the server get a new version? The red button cannot do it when the image holds the code | [Docker](8.3-docker/spec.md) | One command on the server, which fetches from GitHub, makes the image and starts it. The alternative is a container that runs from a clone of the repo in a folder, where the button goes on working after a `git pull` |
| What happens to F1 on the computer of the owner after the move? Two that run the same flows would both control the same devices | [Docker](8.3-docker/spec.md) | It is stopped for good, and that computer is only used for development, with data of its own and without the real Home Assistant |
| Does HTTPS come before the move or after? Which domain, who has its DNS, and does the server already have a proxy? | [Docker](8.3-docker/spec.md) | Before. A browser is a new client at each new address and must be approved again, so the final address should be ready first |
| Do agents go on using port 4101 directly, without HTTPS? | [Docker](8.3-docker/spec.md) | Yes. The plugin refuses what comes through a proxy, and the port is only open to the home network |
| Does a card type from a plugin reuse the way of the node UI, with a small template of its own, instead of the template of nodes? | [Card types from plugins](../docs/design/card-types.md) | Yes. The way is the same, and nodes have ports and links that such a card has not |
| Does the right panel make the editor from the settings, so that a plugin only makes one when it needs more? | [Card types from plugins](../docs/design/card-types.md) | Yes, both |
| Are the heading and the page link moved to the same way? | [Card types from plugins](../docs/design/card-types.md) | Yes. The group stays built in, until a plugin wants to make something like it |
| Which card is the first new one? | [Card types from plugins](../docs/design/card-types.md) | A clock, in the demo plugin or as a real one. A picture or a camera is already among what the owner wants later |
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

What has been investigated is in the [research](../docs/research/README.md).
