# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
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

### Notifications

What the owner wants is in the [plan](README.md#later), number 9. All of these are answered before the design is written.

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | Who are the roles? F1 knows no people, only clients, such as a browser, which are administrators or not | Two for now: administrators, and everybody. Finer roles come with "Who may do what". It decides what is shown and is no secret, since every approved client can read all objects |
| 2 | Which levels are there, and what does each do? | Information: only the mark, or a popup that closes by itself if its maker asks for it. Warning: a popup that stays until it is closed. Alarm: a popup that stays until somebody acknowledges it |
| 3 | Is acknowledging done once for the whole home? And closing or reading the others? | Acknowledging counts for everybody, and says which client did it and when. Closing and reading count only for that browser |
| 4 | What happens when the cause is gone, such as a battery that has been replaced? | The notification ends by itself and moves to the earlier ones. An alarm stays until it is also acknowledged, so that nobody misses that it happened |
| 5 | What gives notifications at first? | To administrators: a new version, a plugin or flow that has stopped, and a backup that failed. To everybody: low batteries. Also a block for flows, so that the owner can make any other. Errors of single devices are left out, since there would be many each time Home Assistant restarts |
| 6 | When is a battery low? | When the device itself says so, or its level is below 15 %. It ends above 20 %, so that it does not come and go. One notification for each device. The limit can be changed |
| 7 | Is a phone reached when F1 is not open on it? | Not at first. It needs web push, which goes through the servers of Google or Apple, or the app of Home Assistant, which is a new command there. It is a part of its own afterwards |
| 8 | Are popups shown on a dashboard that fills the screen, such as on the tablet on the wall? | Warnings and alarms, but not information |
| 9 | What can be managed? | Administrators choose for each source, such as low batteries: whether it is on, its level and who gets it. Earlier notifications are kept for 90 days. Muting one device can come later |
| 10 | Where are the mark and the popups? | A bell with a number in the top bar, and the popups below it at the top right. At most three are shown, and then "4 more". The bell opens a small list, with a way to the notification center, which is a view of its own |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
