# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Is a dashboard made larger or smaller as a whole, with its texts and buttons, so that only the format matters? | [Dashboards in a format](../docs/design/dashboard-formats.md) | Yes. It then looks the same everywhere, also in the editor |
| What does a screen show that has another format than the dashboard? | [Dashboards in a format](../docs/design/dashboard-formats.md) | The whole width. It scrolls when the screen is too low, and has empty room at the bottom when it is too high |
| What happens when a tablet is turned? | [Dashboards in a format](../docs/design/dashboard-formats.md) | The same dashboard fills the new width, so it is smaller upright. Somebody who uses both makes a dashboard for each |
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
