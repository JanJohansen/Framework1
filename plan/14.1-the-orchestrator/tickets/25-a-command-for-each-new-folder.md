# 25: A command for each new folder

**What to build:** a project has a command that F1 runs in each new folder of a task, such as `bun install`, so that agents can run the tests of a project with packages.

**Blocked by:** None

The owner decided 2026-12-30 that it is built, and it came before the graph as an editor, whose design needed answers first. `node_modules` is not in Git, so a new worktree does not have it, and the tests of most projects cannot be run there.

- [x] The command is a setting of the project, and is empty at first. Only an administrator can set it
- [x] F1 runs it in the folder of a task before the agent begins, and the page shows that it does
- [x] When it fails, the task waits for a person, who sees what the command said
- [x] It is not run again for a task that goes on in the folder that it has
- [x] The design says so
- [x] The owner has tried it, 2027-01-02
