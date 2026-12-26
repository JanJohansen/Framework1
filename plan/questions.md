# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### 8.3 Docker

| Question | Suggested answer |
| --- | --- |
| Which system does the home server run, and are Docker and Docker Compose on it already? | The owner says. F1 does not care, but the instructions do |
| How do the plugins reach Home Assistant and TeamSpeak from the container, and is one of them on the same server? | By the addresses in `.env`, as today. If one is on the same server, its address must be the IP address of the server and not `localhost` |
| By which names is F1 opened, besides its IP address? A browser is let in only at a name that F1 knows, for [safety](../docs/design/protocol.md#who-may-connect) | A setting `F1_NAMES` in `.env`, with a list such as `f1.home, f1.local`. Without it, only the IP address works in a container, since F1 cannot see the name of the server from there |
| Where are the backups? | In a folder of their own outside the container, set in the Compose file. The owner says which disk |
| Which time zone? A container has UTC, and "each night at 03:00" and compacting by the day would follow that | `Europe/Copenhagen`, as `TZ` in the Compose file |
| How is F1 moved there? | It is started empty on the server. The two parts are downloaded here under Backup in Admin, and uploaded and put back there. `.env` is copied by hand |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
