# 04: A layout as a studio

A friend of the owner proposed, 2026-12-30, to make the orchestrator look like a studio for operating agents and not like a chat, and drew a page of it. The owner asked to take it into consideration. Nothing in it is decided. The suggestions below are the assistant's, and the owner answers the [question](../../questions.md#to-decide).

**What to build:** what the owner chooses from the table, when the views are made for real. It does not change the [simple harness](02-a-prototype-of-the-simple-harness.md).

**Blocked by:** the answer of the owner

| Proposed | Today | Suggestion |
| --- | --- | --- |
| One can go from the whole team to the details of what is run without losing the context | [Agreed](../../../docs/design/orchestrator.md#what-is-seen): what is selected in one view is selected in the others | Keep it |
| Navigation at the left, the work in the middle, and an inspector at the right | The [main frame](../../../docs/design/main-frame.md) has all three. The prototype was a page of its own and had no navigation | Yes, with the main frame |
| Dark, technical, and with much information | So is the look of F1 | Yes |
| **Overview:** how many agents, active tasks and tasks that wait for a person, with the latest activity | Only a line at the top of the page | Yes, it is new. It covers all teams, and each number leads to what it counts |
| **Agent Teams:** a team with its graph | The graph and the board of one team | Yes. The list of teams is new |
| **Tasks** | The board of one team | The board stays with its team. A list across teams waits until there are several |
| **Messages** and **Executions** as pages | Both are entries in the time line of the debugger | No pages of their own, but filters in the debugger. Apart, one no longer sees which message led to which command |
| **Workflows** | The order of the work is the columns of the board, and who gives work to whom is the graph | No, since it would be a third place that says the same |
| **Configuration:** agents, harnesses, models, tools and skills | Agent definitions and harness instances are objects. Where they are edited has not been designed | Yes, as a group of its own, apart from the daily work |
| **Objects** | The Explorer | No, the Explorer is in the navigation already |
| The state of the system at the top and in the footer | The footer of the main frame shows the connection and the status of plugins | Yes, in the footer, with the harnesses that run |
| The colour of an agent in the graph says whether it works, waits or is free | The state is shown in the graph | Yes, together with the text, so that it does not depend on the colour alone |
| "2 seconds ago" | F1 writes a [moment](../../../docs/design/main-frame.md#times-dates-and-units) as `2026-12-30 14:05:09` | No, the rule of F1 holds |

- [ ] The owner has said which of them are wanted
- [ ] What is wanted is in the design
