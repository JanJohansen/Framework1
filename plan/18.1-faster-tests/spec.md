# Spec: Faster tests

Only the tests that a change can affect run before a commit, and the rest run at fewer times. The owner asked for it 2027-01-01, since much time is spent on testing. The owner agreed to the main lines the same day.

## Before

Until 2027-01-01, `bun run verify` ran the type check and every test before each commit, whatever was changed, also for a commit with only Markdown.

| Part of `verify` | Size | Time in a saved run where all passed |
| --- | --- | --- |
| Type check | The whole repo | 20 s, at the same time as the tests below |
| Tests without a browser | 237 files | 72 s |
| Browser tests | 72 parts, of which 59 are in `apps/home`. 65 in that run | 168 s |
| All of it | | 240 s |

- **The browser tests take most of the time.** Those of generic plugins, such as `flow-tree` and `explorer-panel`, are in `apps/home` too, so their folder does not say what they test.
- **A failure is expensive.** In the run of 2027-01-01, the browser tests took 544 s. One part, `explorer-details`, took 484 s of it, since four of its tests waited for their limit of 120 s, one after the other.
- **A push with a change to the code publishes the Docker image,** and GitHub runs no tests before it. `verify` on the owner's computer is the only check.

## What it does

| When | What runs |
| --- | --- |
| While something is built | The files of tests that it is about, as today |
| Before a commit | The type check, and the tests of the segments that the change can affect. Nothing for a commit with only documents |
| After a push | Everything, on GitHub and not on the owner's computer. The image is only published when it passes |

- **Segments are the modules that are there already:** the framework, each plugin and each app. `bun run verify speech` runs one of them.
- **What a change affects is calculated** from what the modules import, and not from a list that somebody keeps. A change to the core or the SDK affects everything. A change to the plugin `speech` affects its own tests, and the browser tests that use it.
- **Each browser test says which plugins it uses,** since a page loads its plugins when it runs and no import shows it. One that says nothing always runs.
- **A browser test ends at its first failure by time limit,** so that one mistake costs 2 minutes at most, and not 8.
- **`bun run verify all`** runs everything on this computer, such as before a large change is finished.

## Decisions

By the owner, 2027-01-01:

- Before a commit, only the tests that the change can affect run, and none for documents.
- The full suite runs on GitHub after each push, and the image is only published when it passes.
- The assistant looks up the last full run at the next commit, so that its result is known one commit later.

Chosen by the assistant: how the affected tests are found, and that a browser test ends at its first failure by time limit.

## Measured

All tests pass on Linux, 2027-01-01. On GitHub they take about 2 minutes, in 8 jobs at once.

What `verify` chooses for a change in one file, of 241 files with tests and 72 browser tests:

| Change in | Files with tests | Browser tests |
| --- | --- | --- |
| The plugin `speech` | 16 | 7 |
| The plugin `video` | 7 | 4 |
| The plugin `history` | 14 | 11 |
| The plugin `flow` | 28 | 26 |
| The SDK of `flow` | 63 | 33 |
| The plugin `explorer` | 24 | 39 |
| `app.ts` of Home 1 | 6 | 61 |
| The framework | 241 | 72 |

## Out of scope

Removing tests. Whether some browser tests can be replaced by faster ones is seen when it is known which are slow.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The tests pass on Linux](tickets/01-the-tests-pass-on-linux.md) | Done |
| [02 GitHub tests each push](tickets/02-github-tests-each-push.md) | Done |
| [03 Only what a change affects](tickets/03-only-what-a-change-affects.md) | Done |
| [04 A failure ends sooner](tickets/04-a-failure-ends-sooner.md) | Done |
