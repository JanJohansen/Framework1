# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may see and change which dashboards? | After the first dashboards | Together with the next question |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

## Dashboards

What the owner must answer before [part 10.1](10.1-dashboards/spec.md) is built. The spec has what is proposed.

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | How are cards placed, and what happens on a narrow screen? | A grid with 4, 8 or 12 columns, for a phone, a tablet or a computer. Too narrow: placed again in reading order, and one column on a phone. Tried in the real thing instead of a prototype |
| 2 | What does the card of a device show? | Its name and the ports that one chooses, with controls. It begins with the most important ones. The name opens the device in the Explorer |
| 3 | What does the card of a value show? | The value in large text with its unit, and its last day as a small graph, which can be turned off. A click opens its history |
| 4 | Who may make and change dashboards, until there are access rules? | Every approved client, as for saved views. Nothing changes without "Edit" |
| 5 | How is one changed? | "Edit", then "Save" or "Cancel", on a computer or a tablet. On a phone, one can only look and use the controls |
| 6 | Can a dashboard fill the whole screen, without the frame of F1? | Yes, with a button, and in the address, so that a tablet on the wall can open it that way |
| 7 | Is there a card with only a heading, to divide a dashboard? | Yes, although it is not among the first three cards |
| 8 | May the assistant build all the tickets without stopping in between? | Yes. Each is tested, committed and pushed, and the owner tries the whole |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
