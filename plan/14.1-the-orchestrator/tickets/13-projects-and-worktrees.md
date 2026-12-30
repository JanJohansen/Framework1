# 13: Projects and worktrees

**What to build:** a team works on a project, and each task has a [folder of its own](../../../docs/design/orchestrator.md#projects-and-git).

**Blocked by:** 07

- [x] A project is a folder with a Git repo, and has its list of allowed commands
- [x] A task gets a branch and a worktree, or shares the folder if the project says so, and then one at a time
- [x] An approved task is merged into the main branch of the local copy, and one that cannot be merged goes back
- [x] A worktree with changes that are not committed is never removed by itself
- [x] Nothing is sent to GitHub

## As built

- **A project is made in Configuration,** from a folder with a repo that has its main branch checked out. The [design](../../../docs/design/orchestrator.md#projects-and-git) says what is done with Git.
- **Approving and sending back** come with the tasks, in ticket 14. This ticket has what they need, with tests on real repos.
- **A worktree with something that is not committed stays,** also when its task has been merged, and F1 writes it in its log.
- **A new worktree has no packages installed,** since `node_modules` is not in Git. The practice repo needs none. A command that F1 runs in each new folder is in [Later](../../README.md#later).
