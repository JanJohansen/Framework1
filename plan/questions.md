# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| In which order are the models for speech tried, and where is it set? | [Ticket 20](16.2-speech/tickets/20-what-the-owner-found-with-agents.md) of speech | Two lists in the settings of Speech, one for speaking and one for hearing. The model that is chosen at a text to speech comes first, and then those of the list that know the language. Pocket TTS is last for English, since it needs no graphics card. For Danish, all models that speak need one, so a small one must be found first |
| Is the output `error` linked as a list of texts, as it is now, or is there also a simple text? | [Ticket 20](5.2-explorer/tickets/20-the-output-error-is-shown.md) of the Explorer | As it is. Its value is a list, since several things can be wrong, and a script can read it. An event for each new error is added when somebody needs it |
| Which calls may a link make? F1 does not save who created a link, and the owner does not want a state that is stored beside the real one, 2027-01-01 | [Roles](17.3-roles/spec.md) | Calls for developers, when the owner of the link is a plugin, or a client that is a developer or an administrator now. Never calls for administrators. Flows then go on working when somebody gets a lower role, since the plugin `flow` owns their links, and nothing new is saved. It replaces a line in the [design](../docs/design/roles.md#what-changes-in-the-code) |
| Does every client that is not an administrator become a guest after the update with roles? It could, as the owner said 2027-01-01, who wants to discuss the roles separately | [Roles](17.3-roles/spec.md) | Yes, as the [design](../docs/design/roles.md) says, and Admin says so after the update |
| How do the words get [from a harness to a provider](../docs/design/model-providers.md#who-has-the-key): through an address that the object of the provider gives, or all through F1? | [Ticket 28](14.1-the-orchestrator/tickets/28-model-providers.md) of Agents 1 | The address, since Pi and all such programs know that interface already. The object is still in F1 |
| Is Plapre 3, which speaks Danish, put off? It needs vLLM, and its makers do not say that it runs on Windows | [Ticket 15](16.2-speech/tickets/15-edda-and-plapre.md) of speech | Yes, since Danish is only nice to have, and VoxCPM2 and OmniVoice speak it |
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
