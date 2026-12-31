# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How do the words get [from a harness to a provider](../docs/design/model-providers.md#who-has-the-key): through an address that the object of the provider gives, or all through F1? | [Ticket 28](14.1-the-orchestrator/tickets/28-model-providers.md) of Agents 1 | The address, since Pi and all such programs know that interface already. The object is still in F1 |
| Is Plapre 3, which speaks Danish, put off? It needs vLLM, and its makers do not say that it runs on Windows | [Ticket 15](16.2-speech/tickets/15-edda-and-plapre.md) of speech | Yes, since Danish is only nice to have, and VoxCPM2 and OmniVoice speak it |
| Is there one [shared microphone](../docs/design/talking.md#a-microphone-from-anywhere-and-a-speaker-to-anywhere) for each purpose, and one shared speaker to all browsers? | Talking from a dashboard is built | Yes. With one microphone for everything, a flow cannot tell a question from a broadcast |
| Does how answers are read aloud become [ports of the browser's object](../docs/design/talking.md#what-is-not-an-object-today)? | The same | Yes |
| Do the plugins of the agents [move to `plugins`](../docs/design/talking.md#the-agents-in-home-1), or does Home 1 also look in the folder of Agents 1? | The agents are in Home 1 | They move, with their SDK, since they then belong to two apps |
| May flows talk to an agent only when an administrator has turned it on for that agent? | [An agent in a flow](../docs/design/talking.md#an-agent-in-a-flow) is built | Yes |
| Does an agent in Home 1 get tools to control the home? | The same | Not at first. The flow acts on the answer |
| Do guests see only the [saved views of History that are on a dashboard](../docs/design/roles.md#history-for-guests), or also a list of all? | Roles are built | Only those on a dashboard |
| Is video in the [overview of the sound](../docs/design/sound-overview.md#to-decide) too? | It is built | No |
| In which order are the shared microphone and speaker, the overview, the roles and the agents in Home 1 built? | They are built, when the designs are agreed | In that order |
| Who may see and change which dashboards? Until then, everybody sees them and administrators change them | After the roles | Developers change them. Whether some are only for some is asked when somebody needs it |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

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
