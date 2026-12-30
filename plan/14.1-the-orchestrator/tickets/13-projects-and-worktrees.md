# 13: Projects and worktrees

**What to build:** a team works on a project, and each task has a [folder of its own](../../../docs/design/orchestrator.md#projects-and-git).

**Blocked by:** 07

- [ ] A project is a folder with a Git repo, and has its list of allowed commands
- [ ] A task gets a branch and a worktree, or shares the folder if the project says so, and then one at a time
- [ ] An approved task is merged into the main branch of the local copy, and one that cannot be merged goes back
- [ ] A worktree with changes that are not committed is never removed by itself
- [ ] Nothing is sent to GitHub
