# Updating F1 design

**Proposed 2026-12-27, and not approved or built yet.** The page says that there is a new version of F1, and a button restarts F1 with it. The owner's idea. What is open is in the [questions](../../plan/questions.md#to-decide).

## What it is for

F1 runs with `bun start`, so that tablets can open it. Today somebody must then stop it and start it again to get what is new. `bun run dev` shows changes at once, but only on the computer that it runs on, and what runs in the server is not updated either.

## A new version

- **It is a new commit in the folder that F1 runs from.** F1 remembers the commit that it was started with, and looks at which one is there now. Nothing is fetched from the internet.
- **Files that are changed and not committed do not count,** since they can be half finished. Commits are only made when the tests pass.
- **F1 shows the first lines of the new commits,** so that one sees what is new.

## Updating

- **Administrators see a mark in the top bar,** with what is new and the button "Restart with the new version". Nobody else sees it, and it is not shown on a dashboard that fills the screen.
- **The new page and plugins are made before anything stops.** If that fails, F1 goes on as it is, and the message says why.
- **The restart is a new process.** `bun start` becomes a small program that starts F1 and starts it again when it is asked to. If the new version does not start, the message is in its window, since there is no page then.
- **Flows and plugins stop for the few seconds that it takes.** The clients connect again by themselves, as they do today.
- **Open pages load themselves again,** so a tablet on the wall gets the new version without anybody touching it. Where something is being edited, there is a message with a button instead.

## Not in this part

- Fetching new versions from GitHub
- Docker, where a new version is a new image. A container cannot replace its own, so it is decided in [that part](../../plan/8.3-docker/spec.md)
- Going back to the version before
