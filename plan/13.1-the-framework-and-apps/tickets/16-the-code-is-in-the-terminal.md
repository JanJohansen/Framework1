# 16: The administrator code is written in the terminal

The owner tried the print shop, 2026-12-29, and had to run a command of its own to approve the first browser.

**What to build:** when a browser waits and no browser is approved that could let it in, F1 writes an administrator code in the terminal where it runs.

**Blocked by:** Nothing

- [ ] A new browser that waits makes F1 write a code, when no approved browser is an administrator
- [ ] The code works on the page, and is an ordinary administrator code: once, and for 10 minutes
- [ ] More browsers, and pages that are loaded again, do not write new codes while the last one can be used
- [ ] Nothing is written when an approved browser is an administrator, or when what waits is not a browser
- [ ] The page says where the code is, and the command still works

**Where it is:** the code is not committed. It is in a Git stash on the owner's computer, called "Ticket 16 of 13.1", which `git stash list` shows. Its tests pass. The type check, the browser tests and pictures of the page remain.
