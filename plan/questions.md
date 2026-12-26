# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| What is the first of the two tabs in the left panel of Browse called? The owner suggested "New". The same list is also needed for adding an output to a view that is saved already | Saved views, 8.8 | "Outputs" and "Saved views", with a button "New view" that begins with nothing chosen |
| Who may save, change and remove saved views? | Saved views, 8.8 | Every approved client, since a view changes nothing in the home or in what is recorded |
| Is an open view changed when one zooms or chooses another output? | Saved views, 8.8 | No. The page says that it differs from what is saved, with "Save", "Save as new" and "Go back" |
| How are the cards of a dashboard placed, and how are they laid out again on a narrow screen? | Dashboards, 10.1 | A grid that is arranged on a computer, and becomes one column on a phone. To be tried with a prototype |
| Who may see and change which dashboards? | After the first dashboards | Together with the next question |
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
