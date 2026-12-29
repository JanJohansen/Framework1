# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Is the page a part of the framework, or does each app make its own? | [The framework and apps](../docs/design/framework-and-apps.md) | A ready-made part that an app can leave out. The framework itself never needs it |
| Do the generic plugins stay in the same repo as the framework, and the apps too? | [The framework and apps](../docs/design/framework-and-apps.md) | Yes, one repo until a second app is really used. The borders are the same, and a change through several layers is one commit |
| Where do the types for homes go? | [The framework and apps](../docs/design/framework-and-apps.md) | A package of their own, `@f1/home-types`, that any plugin for homes can use |
| Does "instantiate a plugin" mean to add it once, or to have several of the same, such as two Home Assistants? | [The framework and apps](../docs/design/framework-and-apps.md) | Once at first. Several need a name for each instance in the IDs of objects, and a design of their own |
| Is a plugin that is found started by itself? | [The framework and apps](../docs/design/framework-and-apps.md) | No. An administrator adds it, except those in the list of the app |
| What may a script that is allowed to modify objects change? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | What a user who is not an administrator can on the page: inputs, and calls that are not for administrators. No configuration, no tags, and nothing is removed |
| Does a node keep that permission when it gets a new version of its script type? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | Yes when a user chooses the version, and no when an agent does |
| May such a script modify an object with the tag `protected`? | [Scripts that modify objects](12.1-notifications/tickets/10-scripts-that-modify-objects.md) | Yes. Agents then cannot control a node that has the permission, or anything that leads to it, since they could reach the object through it |
| Does a subscription get `onSet` too, which is called each time a value is set, also to what it already is? The inputs of a script have it. For a subscription, F1 would have to send messages about values that have not changed | Nothing | No. `onChange` of the whole output, such as `hue/lamp-3:outputs.on`, is already called each time, since the output then has a new time |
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
