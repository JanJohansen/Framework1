# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How do the words get [from a harness to a provider](../docs/design/model-providers.md#who-has-the-key): through an address that the object of the provider gives, or all through F1? | [Ticket 28](14.1-the-orchestrator/tickets/28-model-providers.md) of Agents 1 | The address, since Pi and all such programs know that interface already. The object is still in F1 |
| Is Plapre 3, which speaks Danish, put off? It needs vLLM, and its makers do not say that it runs on Windows | [Ticket 15](16.2-speech/tickets/15-edda-and-plapre.md) of speech | Yes, since Danish is only nice to have, and VoxCPM2 and OmniVoice speak it |
| Are the three [roles](../docs/design/roles.md#to-decide) right: guest, developer and administrator? Do they come before people who log in, do guests have History, and are protected objects a part of it? | Roles are built | Yes to all four |
| Is the [talk button](../docs/design/talking.md#to-decide) an object that works on every tablet, and is it only held at first? | It is built | Yes |
| Is a flow that talks to an agent [in Home 1](../docs/design/talking.md#an-agent-in-a-flow), with a connection to Agents 1? | An agent in a flow is built | Yes, since the tablets are there |
| Is the [overview of the sound](../docs/design/sound-overview.md#to-decide) a tab on the page Speech, which only shows? | It is built | Yes |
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
