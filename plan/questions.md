# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How fine is the grid of a dashboard? Today, a step is 68 pixels down, and about 140 across on a wide screen | [Ticket 10 of the dashboards](10.1-dashboards/tickets/10-feedback-after-more-use.md) | A quarter of that: 17 pixels down, and 48 columns instead of 12 for a computer. Existing dashboards look the same as before |
| Does a card use the look that a node has in a flow, for every plugin, when there is no look made for cards? | [Ticket 10 of the dashboards](10.1-dashboards/tickets/10-feedback-after-more-use.md) | Yes, with an adapter. A look for cards comes first, then that of the node, then the generic one, and one can choose another for each card. The marks for links are left out |
| What does the filter in the list of what can be added go by? | [Ticket 10 of the dashboards](10.1-dashboards/tickets/10-feedback-after-more-use.md) | Where an object comes from, such as Home Assistant, Flows or History, with everything from the start |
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
