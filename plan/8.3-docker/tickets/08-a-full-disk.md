# 08: A full disk

**What to build:** when the disk with the data folder is full, F1 says so plainly, in the log and on the page, and works again by itself when there is space.

**Blocked by:** None

**Decided by the owner, 2026-12-31:** F1 starts without backups when the disk is too full for them, and Admin says so, since the home works without them.

**Decided by the owner, 2027-01-01:**

- When the databases cannot be written either while F1 starts, the server logs one sentence and exits, and is started again until there is space. An administrator has to make space. F1 does not run without saving, which would silently lose changes.
- Administrators get a notification when less than 1 GB is free on the disk with the data folder. It may not save anything, as the owner said, but is worth having.

**What happened, 2026-12-31:** something else had filled the disk of the server. F1 ended 17 times in a row while it started, with `ENOSPC: no space left on device, mkdir '/data/temporary'` from `startBackups`. The log showed a piece of source code, and then errors from plugins that could not connect, which were only a consequence. F1 started by itself when there was space again, and a check of both databases found no damage.

- [ ] The log says in one sentence that the disk is full, which folder it is about, and what to do. It shows no source code
- [ ] The errors of plugins that lose F1 while it starts do not hide the reason
- [ ] F1 starts without backups when only their temporary folder cannot be made. `f1/backup` then says why in `error`, and Admin shows it
- [ ] Backups work again without a restart when there is space
- [ ] It is seen what F1 does when the disk becomes full while it runs, for both databases, and what is missing gets a ticket
- [ ] The [guide](../../../docs/docker-guide.md#when-something-is-wrong) says what to do, and which files in `data` must never be deleted, such as those that end in `-wal`
- [ ] The server exits with one sentence in the log when the databases cannot be written while it starts, and starts when there is space
- [ ] Administrators get a notification when less than 1 GB is free, and it closes when there is space again
