# Backup design

How everything that F1 has saved is copied to files, and restored. The owner decided [the main lines](../../plan/8.2-backup/spec.md#decisions), 2026-12-26. How far it is built is in the [plan](../../plan/README.md). What is saved, and where, is in the [Core DB](core-db.md#what-is-held-and-saved).

## What a backup is

A backup is one SQLite file with one of the two parts of what F1 has saved:

| Part | File in the data folder | What is in it |
| --- | --- | --- |
| `framework1` | `framework1.sqlite` | Everything but history: flows, script types, approved clients, configuration, tags, which outputs are recorded, the ages of the policies, and the [files of plugins](#files-of-plugins) that belong in it |
| `history` | `history.sqlite` | What has been recorded. It grows large, so it is a choice of its own |

- **Most files of the plugins are in none of them,** such as the log of the orchestrator. They are in `plugin-files` in the data folder.
- **The settings of the plugins are in `framework1`,** such as the token for Home Assistant. What is in `.env` is in none of them, such as the port of F1.
- **A backup must be kept where others cannot read it.** It has the configuration as it is, also the secret texts, and the hashes that approve clients.
- **It is a whole and correct file, made while F1 runs.** SQLite copies it with `VACUUM INTO` on a thread of its own. Nobody waits for that: 210 MB took 1.3 seconds, and no write took longer than 1.3 ms meanwhile.

### Files of plugins

What a plugin puts in the folder `backed-up` in its own folder is in every backup of `framework1`, such as the audio files of the plugin `audio`. All other files of plugins are not.

- **In a backup they are in the table `plugin_files`,** with their path and content. It is only in backups, and not in the database that F1 runs from.
- **Each backup has all of them.** With the last 14 nightly ones, 100 MB of files take 1.4 GB, so only what cannot be made again belongs there.
- **Putting one back replaces them.** Files that are not in the backup are gone afterwards, and are in the one with the reason `before-restoring`. A backup from before there was such a table leaves the files alone.
- **The paths are checked** when a backup is uploaded and when it is restored, so that nothing is written outside these folders.

## The folder

Backups are in `backups` in the data folder. `F1_BACKUP_FOLDER` in `.env` chooses another folder, which should be on another disk. The name says what each is:

```
framework1-2026-12-26-030000-nightly.sqlite
framework1-history-2026-12-26-030000-nightly.sqlite
framework1-2026-12-26-141502-before-restoring.sqlite
framework1-2026-12-20-030000-uploaded.sqlite
```

- **F1 only looks at files with such a name.** Anything else in the folder is never shown or deleted.
- **Backups of history were called `history-…` until 2026-12-28.** F1 still knows them, and treats them like the new ones.
- **A copy gets its name when it is finished.** Until then it ends in `.part`, so half a copy never looks like a backup.
- **How many are kept:** the last 14 nightly ones, which can be changed, and the last three for each of the other two reasons. Each part is counted on its own.
- **The time is that of the computer where F1 runs.** The page shows it in the time zone of the browser.

## When they are made

- **Each night at 03:00.** If F1 did not run then, it makes the backup a minute after it has started.
- **History is not in it from the start.** An administrator chooses how many nightly backups of history are kept, and 0 means that none is made. Those that are there already are then left alone.
- **When one fails,** such as when the disk is full or gone, `f1/backup` says why in `error`, Admin shows it, and F1 tries again after an hour.

- **When the folder `temporary` in the data folder cannot be made,** such as when the disk is full at the start, F1 runs without backups. `error` says why, and F1 tries again every minute.

## The object

F1 owns `f1/backup`, with the type `backup@1`.

| | |
| --- | --- |
| Outputs | `backups`, a list with the name, part, reason, time and size of each. `folder`. `isRestoring`. `restored`, which backup F1 was last restored to, until it is started again |
| Configuration | `kept` and `historyKept` |
| Calls, for administrators | `prepareDownload`, `prepareCopy`, `prepareUpload` and `restore` |

### Files to and from the browser

A file does not go through the protocol, since a history can be many gigabytes. The page makes up a random key and gives it with a call, which only an administrator can make. The key then opens `/backups/<key>` once, within a minute.

| Call | `/backups/<key>` then |
| --- | --- |
| `prepareDownload` with the name of a backup | Gives that file |
| `prepareCopy` with a part | Gives a copy of how it is now, which is not kept in the folder |
| `prepareUpload` | Takes a file, checks it, and puts it in the folder. The time when it was made comes from its name, if F1 has given it that |

The file goes a piece at a time. With a history of 296 MB, F1 used at most 27 MB more memory, others had their answers within 9 ms, and putting it back took 2 seconds (2026-12-26).

## Putting one back

An administrator chooses a backup from the list. One from somewhere else is uploaded first, and is then in the list too.

1. F1 checks that the file is whole and is one of the two parts, and opens a copy of it to see that it can be used.
2. It saves how it is now, as a backup with the reason `before-restoring`.
3. It stops everything, replaces the file in one step, and starts again in the same process at the same address. Open pages connect again by themselves.

- **When something is wrong in 1 or 2, nothing is changed,** and `error` says why.
- **Only the part in the backup is restored.** The other one stays as it is.
- **Clients that were approved after the backup was made have to be approved again.** That can also be the browser that asked for it. The [administrator code](protocol.md#who-may-connect) is the way back in.
- **After an older history is restored,** F1 [asks the plugins](core-db.md#backfill) for the time since then, as when it has not been running.
