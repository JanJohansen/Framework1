# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Are the objects in a group small cards of the same size, each with the look that it has elsewhere, or rows in a list? | [Self-filling cards](../docs/design/self-filling-cards.md) | Small cards. The looks from flows can then be used, and a wide and low one is nearly a row |
| Can the room of a page be changed in full screen? | [Self-filling cards](../docs/design/self-filling-cards.md) | No. Full screen has only the cards, as the owner decided, and the room is in the address |
| Can a group also be filled by where something comes from and by flow, and not only by kind and room? | [Self-filling cards](../docs/design/self-filling-cards.md) | Yes. They are the filters that the list already has, and give a page for a whole flow |
| Do the cards below a group move down also in the editor? | [Self-filling cards](../docs/design/self-filling-cards.md) | Yes, so that one sees how it will be. The places that are saved are those from before |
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
