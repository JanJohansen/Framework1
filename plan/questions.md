# Open questions

What is not decided yet, and what must be investigated first. A question is removed from here when it is answered. The answer goes in the [architecture](../docs/architecture.md), the [design](../docs/design/) of the part or a [decision](../docs/decisions/).

## To decide

| Question | Before | Suggested answer |
| --- | --- | --- |
| May the tickets 05 to 17 of the [orchestrator](14.1-the-orchestrator/spec.md#tickets) be built one after the other, without the owner agreeing to each step, and before the owner has tried the prototype of the simple harness? | Ticket 05 | Yes, with a commit for each ticket. The work stops at what needs the owner: a new package, anything that is sent out of the computer, or a change of what has been agreed |
| Is the [shared type of harnesses](../docs/design/orchestrator.md#the-shared-type) right? | Ticket 06 | Yes. Ticket 12 corrects it with what Pi shows |
| Does the [log](../docs/design/orchestrator.md#the-log) have a file of its own, and does the framework give each plugin a folder for it? | Ticket 09 | Yes, kept for 30 days and not in the backup |
| What happens to the code when the owner approves a task? | Ticket 13 | F1 merges its branch into the main branch of the local copy. Each task has a worktree, and nothing is sent to GitHub |
| Are the five [tools for colleagues](../docs/design/orchestrator.md#a-team) right, and does a small user request become a single task? | Ticket 15 | Yes to both |
| How many tokens may a task and a day use? | Ticket 15 | 1 million and 20 million, as settings |
| Which commands may real agents run while the owner is away? | Tickets 08, 12 and 17 | Only `bun test`, `bun run test` and the practice program itself, in new practice repos, with the local model. Everything else is answered with no |
| Who may see and change which dashboards? Until then, everybody sees them and administrators change them | After the first dashboards | Together with the next question |
| Who may set which inputs? Is a protected object marked with a tag? | Other people than the owner use F1 | A design discussion of its own |
| Can calls and streams be recorded too? | Nothing | Decide after states and events work |
| Can two clients exchange stream data directly? | Nothing | Decide when the server becomes a bottleneck |
| Which other [shared types](../docs/architecture.md#shared-types) should exist? | Nothing | Decide when there are concrete examples |

## To investigate

| Question | Before | How |
| --- | --- | --- |
| What is done when a model for agents and one for speech do not fit on the graphics card at once? | Speech in the [orchestrator](../docs/design/orchestrator.md#speech) | Measurement with the real models. Text to speech can use the processor instead, with Pocket TTS |
| What is done about nodes that are linked in a loop, beyond stopping one that never comes to rest? And about a script that uses up the memory? | Nothing. Put off by the owner, 2026-12-25 | Look at what happens when flows are used |
| Does the common look work in Firefox and Safari? | Somebody uses them | Trial |
| How does the history do on a slow disk? | F1 runs on a computer with one | Measurement |
| What do plugin processes cost on Linux, and on a slower computer? | F1 runs there | Measurement |
| Can a real ESP32 use the protocol as well as the research says? | The first small device | Trial |
| How do packages in several repos find each other, during development and when an app is made? | The repo is divided | Trial with a workspace in VS Code, links between folders and published packages |

What has been investigated is in the [research](../docs/research/README.md).
