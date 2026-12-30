# 23: Files that are not in Git yet

**What to build:** a folder that has files already, but not in Git, can become a project.

**Blocked by:** 21

The owner agreed to it, 2026-12-30:

- [x] When a folder has files that are not in Git, the page shows which ones, and asks before anything is done
- [x] With a yes, F1 makes the repo if there is none, and puts these files in the first commit
- [x] Files that `.gitignore` leaves out are not in the list, and not in the commit
- [x] If the files have changed since the list was shown, it is shown again, so that nothing is committed that nobody has seen
- [x] Without a yes, nothing in the folder is changed
- [ ] The owner has tried it
