# 01: A prototype of what is seen

**What to build:** a page with a made-up team that works on made-up tasks, so that the owner can say whether the views are right. It is throwaway code in `apps/orchestrator/prototype`, made with the skill `prototype`. It was on `main` while the owner tried it, as agreed 2026-12-29, and is now on the branch `prototype/orchestrator-views`. No model is asked and no command is run.

**Blocked by:** None

- [x] It starts with one command, and shows the team in the [drawing](../../../docs/design/orchestrator.md#the-structure): a project manager, two developers and a tester, each in a harness of its own
- [x] A story is played that can be paused, stepped and started again: a task is made, given to a developer, tested, sent back once, and approved. Two tasks go on at the same time
- [x] **Graph:** the agents and who may give work to whom, who works now, and work that is given
- [x] **Board:** the tasks in the columns of the design, with a mark on those that wait for a person
- [x] **Debugger:** a time line with a row for each agent, and an inspector that shows all about the entry that is selected: a message, a tool call with its arguments and result, or a request to a model with its instructions, tokens and time
- [x] **Agent:** its conversation, a field to write in, and a question about a command that is answered with yes, no or "Always allow this"
- [x] What is selected in one view is selected in the others, so that one can go from a card to its agent and its time line
- [x] Everything is seen at once, as the owner chose 2026-12-29: the graph or the board at the top, the time line of the debugger below, and the selected agent on the right. What is selected, and whether the graph or the board is shown, is in the address
- [x] Pictures have been looked at
- [x] The owner has tried it, and finds that it looks good, 2026-12-30
- [x] What was learned, and the name of the branch, is in the [design](../../../docs/design/orchestrator.md#what-is-seen)

**Seen while it was made:**

- The first task, which the project manager divides, has no column that fits. The owner has decided that it is [a user request and not a task](03-a-user-request-is-not-a-task.md).
- "Always allow this" is needed at once. Without it, the same `bun run test` is asked about three times for one small task.
- The person is a member of the graph too, since work comes from them and ends with them. Selecting it shows everything that waits. The owner agreed, 2026-12-30.
