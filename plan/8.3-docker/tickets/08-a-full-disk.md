# 08: A full disk

**What to build:** when the disk with the data folder is full, F1 says so plainly, in the log and on the page, and works again by itself when there is space.

**Blocked by:** None

**Decided by the owner, 2026-12-31:** F1 starts without backups when the disk is too full for them, and Admin says so, since the home works without them.

**Decided by the owner, 2027-01-01:**

- When the databases cannot be written either while F1 starts, the server logs one sentence and exits, and is started again until there is space. An administrator has to make space. F1 does not run without saving, which would silently lose changes.
- Administrators get a notification when less than 1 GB is free on the disk with the data folder. It may not save anything, as the owner said, but is worth having.

- When it has exited for that reason, the supervisor starts it again when there is space, and looks every minute, in Docker and elsewhere. The log has the sentence once.
- When the disk becomes full while F1 runs, F1 goes on, so that the home still works. A change that cannot be saved is refused, with "The disk is full, so the change was not saved".
- It is an alarm. A permanent red header above everything says so to every user, for as long as it lasts.
- The notification about the disk is also shown when it cannot be saved. It is then kept in memory, and saved when there is space. This holds for no other notification.
- The notification about less than 1 GB closes when 1.5 GB is free.

**What happened, 2026-12-31:** something else had filled the disk of the server. F1 ended 17 times in a row while it started, with `ENOSPC: no space left on device, mkdir '/data/temporary'` from `startBackups`. The log showed a piece of source code, and then errors from plugins that could not connect, which were only a consequence. F1 started by itself when there was space again, and a check of both databases found no damage.

- [x] The log says in one sentence that the disk is full, which folder it is about, and what to do. It shows no source code
- [x] The errors of plugins that lose F1 while it starts do not hide the reason
- [x] F1 starts without backups when only their temporary folder cannot be made. `f1/backup` then says why in `error`, and Admin shows it
- [x] Backups work again without a restart when there is space
- [x] It is seen what F1 does when the disk becomes full while it runs, for both databases, and what is missing gets a ticket
- [x] The [guide](../../../docs/docker-guide.md#when-something-is-wrong) says what to do, and which files in `data` must never be deleted, such as those that end in `-wal`
- [x] The server exits with one sentence in the log when the databases cannot be written while it starts, and starts when there is space
- [x] Administrators get a notification when less than 1 GB is free, and it closes when there is space again
- [x] The supervisor starts F1 again within a minute when there is space, also without Docker
- [x] A change that cannot be saved is refused as a whole, and the reason is one sentence. Nothing of it is left in the memory
- [x] Every user sees a red header above everything while the disk is full, also in full screen and with the main frame of another app. It goes away by itself
- [x] A page can be opened while the disk is full. F1 saves something each time a client connects, which must not stop it
- [x] The notification about the disk is shown while nothing can be saved
- [x] The log is saved in its file again when there is space. Until now, one failure ended that until F1 was restarted
- [x] F1 can be stopped and restarted while the disk is full

## Built

Built 2027-01-02. What F1 does is in the [design](../../../docs/design/core-db.md#when-the-disk-is-full), and what an administrator does is in the [guide](../../../docs/docker-guide.md#the-disk-is-full).

- **Tried on a disk that was really full:** a container with a disk of 40 MB, which was filled before F1 started, and in another one while F1 ran. Both worked by themselves within a minute when there was space.
- **Both databases were seen when the disk became full.** `framework1` refused each change with a piece of source code in the log, and some changes stayed in memory although they were refused. History waited in memory already, and was saved afterwards.
- **No browser could have connected,** since F1 saves when a client was last connected. That is now saved later.
- **Less than 10 MB free counts as full,** so a disk must have that much before the header goes away or F1 starts again.
- **The warning about 1 GB is not shown while the disk is full,** since the alarm says more.
- **What is not solved:** a notification from a flow or a plugin, such as about a water leak, is refused while the disk is full. It is [ticket 11](11-notifications-while-the-disk-is-full.md).
