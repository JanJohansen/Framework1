# Updating F1 design

The page says that there is a new version of F1, and a button restarts F1 with it. The owner's idea, approved 2026-12-27. How far it is built is in the [plan](../../plan/README.md).

## What it is for

F1 runs with `bun start`, so that tablets can open it. `bun run dev` shows changes at once, but only on the computer that it runs on. With the button, nobody has to go to the window of F1 to get what is new.

## A new version

- **It is a new commit in the folder that F1 runs from,** except [in a container](#in-a-container). F1 remembers the commit that it was started with, and looks at which one is there now as soon as Git has written that there is another. It also looks every half minute, for a computer that does not tell it. Nothing is fetched from the internet to know it.
- **Only what runs counts:** `framework`, `plugins`, `apps` and the files beside them that decide which packages are used. A commit that only changes documents is no new version.
- **F1 shows the first line of each new commit,** so that one sees what is new.
- **What is half finished is never taken.** The new version starts from the files in the folder, so F1 is not restarted while files that belong to it are changed and not committed. The button then says so.

## What a version is called

`2026-12-28.3` is the third version that was made that day. The owner did not want to read the ID of a commit, 2026-12-28. Admin shows it at the top, with the first seven characters of the ID beside it.

- **Only commits that GitHub makes an image of are counted,** which also are those that change what runs. The day is where the commit was made.
- **It is only for people.** F1, the pages and the updater go on using the ID of the commit, which is never the same for two versions.
- **In a container, it is made with the image,** and otherwise from Git when F1 starts. Both count the same files.

## Updating

- **Administrators get a [notification](notifications.md)** about a new version. It leads to Admin, where what is new and the button "Restart with the new version" are, also after the notification is closed. Until 2026-12-28, it was a red button in the top bar.
- **The new page and plugins are made before anything stops,** in a process of its own with the new code. If that fails, F1 goes on as it is, and the message says why.
- **The packages are installed first,** as `bun install` does it, since a version can have new ones or have moved some. It takes no time when there are none, and only packages that are not on the computer already are fetched from the internet.
- **F1 keeps the files of its page in memory,** 14 MB, since those on the disk are replaced meanwhile.
- **The restart is a new process.** `bun start` is a small program that starts F1, and starts it again when it ends with exit code 75. If the new version does not start, the reason is in its window, since there is no page then.
- **Flows and plugins stop for the few seconds that it takes.** The clients connect again by themselves.

`.env` is read when `bun start` begins. A change in it needs that F1 is stopped and started by hand.

## In a container

F1 on a server is an image and has no Git. A new version is then a newer image on GitHub, and a container beside F1 starts it. The page and the object are the same. See the [Docker design](docker.md#a-new-version).

## Open pages

A page remembers the version that it came with, and loads itself again when F1 has come back with another. A tablet on the wall gets the new version without anybody touching it, and the address leads to the same view.

A restart by hand with changes that are not committed has the same version, so the page is then loaded again by hand.

Where somebody is editing, a message has a button instead. That is when:

- the cursor is in a text field, or a dialog is open
- a dashboard has a draft, also while another view is open
- a configuration is changed and not saved
- a plugin says so with [`tellEditing`](framework-sdk.md#the-ui-of-a-plugin)

## The object

F1 owns `f1/update`, with the type `update@1`. It is not there during development, or where F1 does not know its commit.

| | |
| --- | --- |
| Outputs | `version`, the commit that runs. `release`, what people call it. `news`, the first lines of the new commits. `hasUnfinished`. `isUpdating`, while the new version is prepared. `error` |
| Call, for administrators | `update` |

## The log

Admin shows what F1, its plugins and an update write to stdout and stderr, in the tab Log. Agreed with the owner 2027-01-01.

```
bun start / container
  supervisor (start.ts) ── data/log/f1.jsonl
    │  ▲ stdout and stderr of the server
    ▼  │
  F1 server (main.ts) ── f1/log:outputs.lines ──► browsers and other clients
    ▲ stdout and stderr
  plugin processes, bun install, the updater
```

- **There is one log,** the stream output `lines` of `f1/log`. It is a `bytes@1`, and each piece is a list of lines in JSON: `ts`, `source`, `isError` and `text`. The first piece has the latest 2000 lines, and then each new line comes. Nothing is left out for a slow receiver.
- **`source` is the ID of an object:** `f1/app`, `f1/update`, or a plugin such as `plugin/flow`.
- **The supervisor keeps it,** since it is still there when the server fails. The lines of a start that failed and of an update are therefore there afterwards. The file is in `log` in the data folder, and has at most 4000 lines.
- **Everything is still written in the window of F1,** and in the log of Docker.
- **Every approved client can read it,** as the owner decided, until there is a generic access control. Whoever writes to stdout keeps secrets out of it. F1 hides nothing afterwards.
- **The administrator code is not in it,** since whoever reads it could become an administrator. It is only in the window of F1 and in the log of Docker.
- **There is no log during development,** or with a supervisor from before 2027-01-01. An update replaces the server and not the supervisor, so `bun start` is then stopped and started once.
- **Each start begins with the line `--------------`,** which the server writes first, as the owner asked for 2027-01-01.

## Not included

- Fetching new versions from GitHub to the folder
- Going back to the version before
