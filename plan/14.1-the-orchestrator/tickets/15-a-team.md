# 15: A team

**What to build:** a project manager, two developers and a tester [work together](../../../docs/design/orchestrator.md#a-team).

**Blocked by:** 14

- [x] A team definition says which agents, how many, who may give work to whom, the columns and the limits
- [x] Agents are told whom they can reach, and have the five tools of the design. F1 refuses what the lines do not allow
- [x] A task waits when nobody is free, and a developer takes the next one
- [x] An agent never gives another a freer mode than its own
- [x] At most 4 agents work at once, the amounts of tokens hold, and one button stops all
- [x] After a restart, no task is lost or done twice
- [x] The story of the first prototype is played with the made-up model as a test

## As built

- **How agents reach each other** is in the [design](../../../docs/design/orchestrator.md#a-team).
- **The limits are settings for all teams,** and not a part of the team definition.
- **`give_task` has no name of a colleague,** since whoever is free first takes the task.
- **A project manager that has made no task is asked whether that is right** before the user request is finished. It is when somebody only asked something.
- **After a restart of F1, agents go on where they were,** since their programs can still run. One whose program has ended too gets a new session, with what has been done and the tasks that it has made already.
- **A team definition is seen under Configuration,** where its name can be changed. The graph as an editor is [ticket 18](18-the-graph-as-an-editor.md).
- **The story of the prototype** is in `apps/orchestrator/test/a-team.test.ts`, with the real simple harness and a real repo.
