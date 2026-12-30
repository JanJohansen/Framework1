# 14: User requests and tasks

**What to build:** a person gives a user request, and its tasks go over [the board](../../../docs/design/orchestrator.md#the-board).

**Blocked by:** 10, 13

- [x] User requests and tasks are objects, are saved, and have the states of the design
- [x] The board has the columns of its team, with the user request above and a mark on what waits for a person
- [x] A person can make, change and move a task, and approve it or send it back with a comment
- [x] A task that has gone back three times stops and asks
- [x] A user request is finished when all of its tasks are
- [x] A task is done from beginning to end by one agent, with the made-up model

## As built

- **A team is made under Teams,** from a project and a team definition. The first time, F1 offers to make the usual definitions: the team for software, and a single developer. How the work goes on is in the [design](../../../docs/design/orchestrator.md#the-board).
- **A user request goes to the first agent of the graph.** One that works on tasks itself gets it as a single task. Refining it into several comes with the tools of ticket 15, so only the single developer is of use until then.
- **A task that is removed leaves its folder and its branch,** since they can have work in them.
- **The tokens of a user request** are shown together with those of its tasks.
- **A notification covers the panel of a task** at the bottom right until it is closed. It is in [Later](../../README.md#later).
