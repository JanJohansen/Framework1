# Spec: updating F1

The page says that there is a new version of F1, and a button restarts F1 with it. The owner can then use `bun start` every day, also for the tablet, and still get what is new at once. The owner approved the [design](../../docs/design/updating.md) 2026-12-27.

## Decisions

Proposed by the assistant and accepted by the owner, 2026-12-27:

- **A new version is a new commit in the folder that F1 runs from,** so what is half finished is never taken.
- **Open pages load themselves again after an update,** except where somebody is editing. There, a message has a button.
- **It is built before the notifications,** and is moved into them later.

Found while it was built:

- **F1 cannot be restarted while files that belong to it are changed and not committed,** since the restart would take them too. The button waits until they are.
- **F1 keeps the finished page in memory.** Making a new version replaces the files on the disk, and the F1 that runs must go on with its own.

## Out of scope

- Fetching new versions from GitHub
- Docker, where a new version is a new image
- Going back to the version before

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The button that restarts F1](tickets/01-the-button-that-restarts-f1.md) | Done |
| [02 Open pages load themselves again](tickets/02-open-pages-load-themselves-again.md) | Done |
| [03 A new version at once](tickets/03-a-new-version-at-once.md) | Done |
| [04 A mark that is seen](tickets/04-a-mark-that-is-seen.md) | Done |
| [05 The version is shown](tickets/05-the-version-is-shown.md) | Done |
| [06 The log of F1](tickets/06-the-log.md) | Done |
| [07 The updater in the log](tickets/07-the-updater-in-the-log.md) | Done |
| [08 A start is seen in the log](tickets/08-a-start-is-seen-in-the-log.md) | Done |
| [09 No error that is none](tickets/09-no-error-that-is-none.md) | To be tried |
