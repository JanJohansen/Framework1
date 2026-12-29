# 16: The administrator code is written in the terminal

The owner tried the print shop, 2026-12-29, and had to run a command of its own to approve the first browser.

**What to build:** when a browser waits and no browser is approved that could let it in, F1 writes an administrator code in the terminal where it runs.

**Blocked by:** Nothing

- [x] A new browser that waits makes F1 write a code, when no approved browser is an administrator
- [x] The code works on the page, and is an ordinary administrator code: once, and for 10 minutes
- [x] More browsers, and pages that are loaded again, do not write new codes while the last one can be used
- [x] Nothing is written when an approved browser is an administrator, or when what waits is not a browser
- [x] The page says where the code is, and the command still works
