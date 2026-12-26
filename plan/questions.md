# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Step 8, F1 every day

The owner decided the order 2026-12-26: the property panels, TeamSpeak 3, a history browser, and history from Home Assistant. Backup and Docker come later.

#### 8.4 History from Home Assistant

About the [proposal](8.4-history-from-home-assistant/spec.md#proposal), after the [trial](../docs/research/home-assistant.md#trial-of-the-history).

| Question | Suggested answer |
| --- | --- |
| Who starts the fetching? F1 knows what is recorded, what is missing and how long it is kept, and the plugin knows Home Assistant. Either F1 asks the plugin for one output and one time, or the plugin finds out for itself what is missing and sends it | F1 asks. A plugin then only has to answer, and another plugin can later give its history in the same way. It is one new message in the protocol |
| Eleven Shelly devices change every few seconds. Should their last 10 days be fetched with every change? That is most of about 100 MB, and about as much as F1 records of them itself in 10 days. The other choice is only the average, lowest and highest of each hour | Yes, every change. It is what the policy for numbers says, and it is summed up after 30 days as the rest |
| A meter, such as for energy, has only its reading at the end of each hour in the old history, and no average, lowest or highest. What should F1 write for such an hour? | The reading before as the lowest, the reading after as the highest, and the middle as the average. When the meter has begun again from zero, only the new reading counts |
| Should one see in a graph what came from Home Assistant, and not from F1? | No, since it is the same value from the same place. Recording says how far the fetching is, and what could not be fetched |

### Step 9, F1 on the home server

#### 8.2 Backup

| Question | Suggested answer |
| --- | --- |
| What is in a backup? | All that is in `framework1.sqlite`: flows, script types, approved clients, configuration, tags and recording policies. History is a choice of its own, since it grows large. The token in `.env` is not in it, and the page says so |
| When is it made? | Each night by itself, with the last 14 kept in a folder that can be on another disk, and with a button in Admin that downloads one |
| How is it put back? | In Admin, by an administrator, after F1 has saved a copy of how it is now. F1 then restarts |

#### 8.3 Docker

| Question | Suggested answer |
| --- | --- |
| Where is the image made? | On the server, from the repo, with Docker Compose. Nothing is published. The data is a folder outside the container |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
