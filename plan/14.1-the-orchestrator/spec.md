# Spec: the orchestrator

An app in which AI agents work together in teams, and are seen and controlled. The [design](../../docs/design/orchestrator.md) says what it is and what has been agreed. The owner agreed to it, and to the tickets 05 to 17, 2026-12-30.

## What it does

A person gives a user request to a team in an [app of its own](../../docs/design/orchestrator.md#an-app-of-its-own), follows how the agents work on it, answers what they ask, and approves the result. Two prototypes come first, tickets 01 to 04, and answer two questions:

- Do the graph, the board, the debugger and the view of one agent show what the owner needs to see?
- What is it like to work with a real agent that asks, and is Manual or Accept edits the right mode to begin with?

## Decisions

By the owner, 2026-12-29, besides those in the design:

- **Nothing is implemented before the documents are agreed.** The tickets 05 to 17 are built one after the other, with a commit for each, as the owner agreed 2026-12-30. The work stops at a new package, at anything that is sent out of the computer, and at a change of what has been agreed.
- **Real agents only run `bun test`, `bun run test` and the practice program** while the owner is away, in new practice repos and with the local model. Everything else is answered with no.
- **Qwen4 is the model for agents.** The comparison with Muse-Glimmer has ended, as the owner decided 2026-12-30.
- **The debugger is in the first prototype,** since it is needed while F1 itself is made.
- **What is seen comes before the harness.**
- **The first real agent works on a small repo that is made for it,** in a folder on the owner's computer, and nothing is sent to GitHub.

## Out of scope

The mode Auto, sending anything to GitHub, a fence held by the operating system, and running on the home server. The tickets 05 to 17 are the app with its first team, and 18 to 20 come after the owner has tried it. The [order](../../docs/design/orchestrator.md#in-which-order) is in the design.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A prototype of what is seen](tickets/01-a-prototype-of-what-is-seen.md) | Done |
| [02 A prototype of the simple harness](tickets/02-a-prototype-of-the-simple-harness.md) | Done. Muse-Glimmer has been [compared](tickets/17-a-real-team.md#the-later-runs) with Qwen4 in Agents 1 |
| [03 A user request is not a task](tickets/03-a-user-request-is-not-a-task.md) | Done |
| [04 A layout as a studio](tickets/04-a-layout-as-a-studio.md) | Decided, and is built with the real views |
| [05 The app starts](tickets/05-the-app-starts.md) | Done |
| [06 A harness with a made-up model](tickets/06-a-harness-with-a-made-up-model.md) | Done |
| [07 The guard and the questions](tickets/07-the-guard-and-the-questions.md) | Done |
| [08 A real model](tickets/08-a-real-model.md) | Done |
| [09 The log](tickets/09-the-log.md) | Done |
| [10 The view of an agent](tickets/10-the-view-of-an-agent.md) | Done |
| [11 The debugger](tickets/11-the-debugger.md) | Done |
| [12 Pi](tickets/12-pi.md) | Done |
| [13 Projects and worktrees](tickets/13-projects-and-worktrees.md) | Done |
| [14 User requests and tasks](tickets/14-user-requests-and-tasks.md) | Done |
| [15 A team](tickets/15-a-team.md) | Done |
| [16 The graph and the overview](tickets/16-the-graph-and-the-overview.md) | Done |
| [17 A real team](tickets/17-a-real-team.md) | Done |
| [18 The graph as an editor](tickets/18-the-graph-as-an-editor.md) | To be tried |
| [19 Speech](tickets/19-speech.md) | In [part 16.2](../16.2-speech/spec.md#tickets), ticket 09 |
| [20 Claude Code and Copilot](tickets/20-claude-code-and-copilot.md) | Not started, and needs a design or an answer first |
| [21 A project from nothing](tickets/21-a-project-from-nothing.md) | Done |
| [22 Whole numbers in the settings](tickets/22-whole-numbers-in-the-settings.md) | Done |
| [23 Files that are not in Git yet](tickets/23-files-that-are-not-in-git-yet.md) | Done |
| [24 Unsloth keeps running](tickets/24-unsloth-keeps-running.md) | Done |
| [25 A command for each new folder](tickets/25-a-command-for-each-new-folder.md) | To be tried |
| [26 What the review found](tickets/26-what-the-review-found.md) | To be tried |
| [27 The answers about the review](tickets/27-the-answers-about-the-review.md) | To be tried |
| [28 Model providers](tickets/28-model-providers.md) | The design is to be agreed |
| [29 What the owner found on the overview](tickets/29-what-the-owner-found-on-the-overview.md) | Done |
| [30 A guide to agents and teams](tickets/30-a-guide-to-agents-and-teams.md) | To be tried |
