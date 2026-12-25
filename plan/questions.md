# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

### What comes after step 7

Steps 1 to 7 are built: objects, the hub, Home Assistant, the page with the Explorer, flows, and a look for nodes. No step is planned after them. These are the candidates, from ["Next"](README.md#next) and from the original ideas of the owner.

| Question | Suggested answer |
| --- | --- |
| What is step 8? | **A backup of all of F1.** The flows, script types, approved clients, tags and history are now worth something, and only flows and script types can be exported. It is also needed before F1 moves to a computer that is always on. The others are the history from Home Assistant, a history browser, blocks from other plugins, and streams or a first small device such as an ESP32 |
| Where does F1 run every day, and does it start by itself there? | Decide it together with the backup, since both are about trusting F1 with the home. Which computer is it? |
| Should a flow show only the ports that have a link, when one wants it to be as simple as possible? | Yes, as one button in the panel of a device, "Hide all without a link". Without it, a device with many ports still says "14 more" |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |

What has been investigated is in the [research](../docs/research/README.md).
