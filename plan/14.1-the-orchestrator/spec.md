# Spec: the orchestrator

An app in which AI agents work together in teams, and are seen and controlled. The [design](../../docs/design/orchestrator.md) says what it is and what has been agreed. It is not finished: two prototypes come first, and the design is corrected with what they show.

## What it does

After the prototypes, nothing that lasts. They answer two questions:

- Do the graph, the board, the debugger and the view of one agent show what the owner needs to see?
- What is it like to work with a real agent that asks, and is Manual or Accept edits the right mode to begin with?

## Decisions

By the owner, 2026-12-29, besides those in the design:

- **Nothing is implemented before the documents are agreed,** and each step is agreed before it begins.
- **The debugger is in the first prototype,** since it is needed while F1 itself is made.
- **What is seen comes before the harness.**
- **The first real agent works on a small repo that is made for it,** in a folder on the owner's computer, and nothing is sent to GitHub.

## Out of scope

Pi, real teams, speech, and running on the home server. They get tickets when the design has been corrected. The [order](../../docs/design/orchestrator.md#in-which-order) is in the design.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A prototype of what is seen](tickets/01-a-prototype-of-what-is-seen.md) | Done |
| [02 A prototype of the simple harness](tickets/02-a-prototype-of-the-simple-harness.md) | To be tried. Muse-Glimmer is still to be compared |
| [03 A user request is not a task](tickets/03-a-user-request-is-not-a-task.md) | Done |
| [04 A layout as a studio](tickets/04-a-layout-as-a-studio.md) | Waits for the owner |
