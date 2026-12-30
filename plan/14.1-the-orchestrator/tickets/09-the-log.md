# 09: The log

**What to build:** everything that agents do is [saved](../../../docs/design/orchestrator.md#the-log) and can be read again.

**Blocked by:** 06

- [x] The framework gives each plugin a folder for its own files, and the guide for plugin developers says so
- [x] Entries are saved by agent, task and time, and are read some at a time
- [x] Nothing is missing after the orchestrator has been restarted while an agent worked
- [x] Entries older than the setting are removed
- [x] No key or other secret of F1 is in it

## As built

- **The folder of a plugin is `plugin-files/<name>`** in the data folder, and its path is in `F1_FILES_FOLDER`. It is removed only when an administrator removes the plugin with all that it has saved.
- **The log is `log.sqlite` in the folder of the orchestrator.** Only an administrator can read it, with the call `read` of `orchestrator/log`. It gives the latest entries of an agent, a session, a task or a period, at most 500 at a time. What is new is the event `entry` of the same object, when it has been saved.
- **An entry that begins and ends is one entry,** in the place where it began.
- **Each entry of an agent has a number.** When one is missing, or after no contact, the orchestrator asks the harness for the rest of the session.
- **What was going on when F1 was stopped** gets the time of the last thing that is known about its session, so that it does not go on for ever.
- **The task of an entry** is saved from ticket 14 on, when there are tasks.
- **The key of the model program is never told to F1 by an agent,** and a test in ticket 08 checks it. An agent can still write what it reads in its own project folder, so a secret in a file there would be in the log.
