# 09: F1 stops in time

**What to build:** F1 saves everything and ends well within the minute that the Compose file gives it, whatever its plugins do.

**Blocked by:** None

**What happened, 2026-12-31:** Docker ended F1 on the server by force, with exit code 137. F1 had run for less than five minutes, and what it last wrote was about a minute before the end. That fits a stop that it did not finish in the 60 seconds of `stop_grace_period`, but the log does not say when it was told to stop. It had not run out of memory. A check of both databases found no damage.

**The cause is not known.** Leads:

- `stopAll` in `framework/core/src/plugin-processes.ts` waits without a limit for the process of each plugin to end, after `SIGTERM`. One that does not end holds F1 up, and the databases are closed only after that.
- The plugin Speech handles `SIGTERM` itself, and waits for its own `stop` before it ends.
- It does not happen each time. When F1 was updated about 40 minutes later, it stopped and started again in little more than a second.
- The TeamSpeak server had stopped answering a few minutes before.

- [ ] The cause is found, by making it happen in a container
- [x] A failing test shows it, with a plugin that does not end if that is the cause. The test decides when the time has passed
- [x] F1 ends a plugin by force when it has not ended within a limit, and the log says which one
- [x] The databases are closed also when a plugin had to be ended by force
- [x] The log says when F1 is told to stop, and when it has stopped

**What was found, 2026-12-31:** the code did wait without a limit for each plugin, and does not any more. Whether a plugin was the cause on the server is not known, and it has not been made to happen in a container. A backup was not: the only one of that day was made at 03:00. If it happens again, the log now says when F1 began to stop, and which plugin did not end.
