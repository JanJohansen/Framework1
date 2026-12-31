# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How do the words get [from a harness to a provider](../docs/design/model-providers.md#who-has-the-key): through an address that the object of the provider gives, or all through F1? | [Ticket 28](14.1-the-orchestrator/tickets/28-model-providers.md) of Agents 1 | The address, since Pi and all such programs know that interface already. The object is still in F1 |
| Is Plapre 3, which speaks Danish, put off? It needs vLLM, and its makers do not say that it runs on Windows | [Ticket 15](16.2-speech/tickets/15-edda-and-plapre.md) of speech | Yes, since Danish is only nice to have, and VoxCPM2 and OmniVoice speak it |
| Who may see and change which dashboards? Until then, everybody sees them and administrators change them | After the roles | Developers change them. Whether some are only for some is asked when somebody needs it |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### Audio

From trying [17.1 Audio](17.1-audio/spec.md), 2027-01-01.

| Question | Before | Suggested answer |
| --- | --- | --- |
| Where is a player heard when Play is pressed on the page Audio? | [Ticket 10](17.1-audio/tickets/10-what-the-owner-found.md) | A button "Listen here" plays it in this browser, linked or not. Play keeps its meaning, and the page says "Waiting for a link" instead of an error for a URL |
| Is the volume of `audio` during an announcement one setting for F1, or one for each browser? | [Ticket 10](17.1-audio/tickets/10-what-the-owner-found.md) | One setting on the page Audio, 0 to 100 %, with 20 % as the default. One for each browser when somebody needs it |
| Are a buffer of 60 seconds for what waits, and a fade of 0.2 seconds, right? | Nothing | Keep both |
| Is it right that a URL takes precedence over a file, and is tried again after 1, 2, 5, 15 and then every 60 seconds? | Nothing | Keep both |
| Are audio files in every backup? 100 MB take 1.4 GB in 14 nightly ones | Nothing | Yes, since sirens and jingles are small |
| May a siren that is repeated block other alarms in the same browser until it is stopped? | Nothing | Yes for now |

### Roles

| Question | Before | Suggested answer |
| --- | --- | --- |
| Which role has the page Audio, which came after the design? | [17.3](17.3-roles/spec.md) | Developers have all of it, also uploading. Guests do not see it, and use push to talk on a dashboard |
| What may a developer do on the pages Agents and Video? | [17.3](17.3-roles/spec.md) | Use and configure both, also agent definitions. Keys, addresses of model servers and the configuration of plugins are for administrators |
| Does a developer see Admin? | [17.3](17.3-roles/spec.md) | Yes, read-only, without secrets and the download of backups |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? [Firefox 143](15.1-the-new-ui/tickets/10-nothing-is-left-of-the-old-look.md#what-was-found) is too old for it | Somebody uses them | Trial with Firefox 146 or newer, and Safari 26 |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |
| How do packages in several repos find each other, during development and when an app is made? | The repo is divided | Trial with a workspace in VS Code, links between folders and published packages |

What has been investigated is in the [research](../docs/research/README.md).
