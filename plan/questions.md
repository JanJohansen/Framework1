# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### 8.7 Settings of plugins in the UI

Comes before 8.3. Each plugin describes its settings, such as address and token, as [configuration](../docs/architecture.md#configuration-of-a-plugin), which Admin shows already. Proposed, and not yet agreed:

| Question | Suggested answer |
| --- | --- |
| How are secrets kept? | As readable text in `data/framework1.sqlite`, as `.env` is today. They are never shown again on a page. They are also in the backups, so those must be kept private. Encrypting them helps only if the key is kept somewhere else, and a backup is then worthless without that key |
| Is it acceptable that a secret goes unencrypted over the home network when it is typed in? F1 uses `http` | Yes, at home. Not if F1 is ever opened from outside, which then needs `https` |
| What happens to the settings in `.env`? | The plugins no longer read them, so that a setting is in one place only. The owner types them in once in Admin |

### 8.3 Docker

What has been answered is in the [spec](8.3-docker/spec.md).

| Question | Suggested answer |
| --- | --- |
| By which names is F1 opened, besides its IP address? A browser is let in only at a name that F1 knows, for [safety](../docs/design/protocol.md#who-may-connect). The owner has not decided, 2026-12-26 | A setting `F1_NAMES` in the Compose file, with a list such as `f1.home, f1.local`. It can be empty, and only the IP address then works. The names can thus be decided later |
| How is F1 moved there? | It is started empty on the server. The two parts are downloaded here under Backup in Admin, and uploaded and put back there. The settings of the plugins come along, when they are in the UI |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
