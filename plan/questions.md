# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| Does a text to speech get the output `modelState` and the call `loadModel`, and a speech to text too? | [Ticket 19](16.2-speech/tickets/19-the-state-of-the-model.md) of speech | Yes, both. The output has the values of the model itself, and not only loaded or not, so that loading and not installed are seen too |
| Do only the tests that a change can affect run before a commit, and none for documents? | [Faster tests](18.1-faster-tests/spec.md) | Yes, calculated from what the modules import |
| Where does the full suite run: on GitHub after each push, or on the owner's computer at the end of a session? | [Faster tests](18.1-faster-tests/spec.md) | On GitHub, and the Docker image is only published when it passes. It must first be tried whether the tests pass on Linux |
| What happens to a link to a call when the role of its creator is lowered? The design only says who may create it | [Roles](17.3-roles/spec.md) | It goes on working, so that flows do not stop. New links and deploys are checked against the new role |
| Is it fine that every client that is not an administrator becomes a guest after the update with roles, and loses Flows, the Explorer and the other pages of a developer until it gets that role? | [Roles](17.3-roles/spec.md) | Yes, as the [design](../docs/design/roles.md) says, and Admin says so after the update |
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
