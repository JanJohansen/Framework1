# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| How do the words get [from a harness to a provider](../docs/design/model-providers.md#who-has-the-key): through an address that the object of the provider gives, or all through F1? | [Ticket 28](14.1-the-orchestrator/tickets/28-model-providers.md) of Agents 1 | The address, since Pi and all such programs know that interface already. The object is still in F1 |
| Is Plapre 3, which speaks Danish, put off? It needs vLLM, and its makers do not say that it runs on Windows | [Ticket 15](16.2-speech/tickets/15-edda-and-plapre.md) of speech | Yes, since Danish is only nice to have, and VoxCPM2 and OmniVoice speak it |
| Is [`audio.push-to-talk@1`](../docs/design/talking.md#audio-input-device-or-push-to-talk) worth having, or are links to individual browsers enough? | Audio routing is built | Have it. Otherwise each tablet needs its own speech-to-text instance and links |
| Which [speaker targets](../docs/design/talking.md#audio-output-devices-and-groups) besides individual browsers: all browsers, configured groups, groups by tag? | The same | The first two, with one type |
| Are `music`, `announcement` and `alarm` separate stream inputs with different priority? | The same | Yes |
| Is there a [separate `audio` plugin](../docs/design/talking.md#a-separate-audio-plugin), and do the types of text to speech and speech to text get clearer names? | The same | Yes, before there are more instances to migrate |
| Does an agent refer to a [text-to-speech instance](../docs/design/talking.md#text-to-speech-is-independent-of-browsers) for Read aloud, with a default in `speech/settings`? | The same | Yes |
| In which order are audio routing, the audio overview, roles and agents in flows built? | The design is settled | Decide when the five above are answered |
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
