# 05: The page in a real browser

**What to build:** One command tries the finished page in the Edge that is installed on the computer, so that the page can be rebuilt without losing what works today.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Design:** [testing decisions](../spec.md#testing-decisions)

- [ ] A command of its own starts the real server with a made-up Home Assistant and drives Edge without a window. `bun test` does not run it
- [ ] No dependency is added
- [ ] It tests what the page does today: a new browser waits with its code, is approved with an administrator code, shows the lamps, and turns one on. A lamp that changes by itself changes on the page
- [ ] It is divided into parts that run at the same time, each with a browser, a server and saved data of its own, and finishes in less than a minute
- [ ] Edge's extensions are off. The browser is closed with a command to itself, and no process or folder is left
- [ ] It refuses to start if an earlier browser still uses the port, and each command has a time limit that says what did not answer
- [ ] It does not touch the real saved data, the real Home Assistant or the user's own Edge
