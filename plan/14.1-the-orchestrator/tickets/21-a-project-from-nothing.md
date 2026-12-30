# 21: A project from nothing

**What to build:** a project can be begun in an empty folder, and F1 makes the Git repo itself.

**Blocked by:** 13

From the owner, who tried it 2026-12-30:

- [x] A folder without a repo is refused, and F1 should make the repo itself
- [x] A new repo is refused because it has no commit yet, which is a bug, since one should be able to begin with an empty project
- [ ] The owner has tried it

What F1 does:

- A folder that is not there is made, when the folder around it is there.
- An empty folder gets a repo with the branch `main` and an empty first commit. A repo without a commit gets that commit too, and keeps the name of its branch.
- A folder with files that are not in Git is refused with the reason, and nothing is changed in it. F1 cannot know whether all of them are to be in Git, such as one with a password.
- A folder inside another repo is refused as before.
