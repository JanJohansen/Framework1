# Framework1

Shared instructions for every AI coding assistant in this repo.

Framework1, F1 for short, is a plugin-based framework in a TypeScript monorepo: a Bun backend, a Vue frontend, and a small core that loads nearly everything else as plugins. Plugins and other clients can run in their own processes and share live, typed objects through a central registry.

It is built one ticket at a time. [README.md](README.md) is the guide to all documents. The most important ones are [plan/README.md](plan/README.md) with where the project is and what is next, [docs/architecture.md](docs/architecture.md) with the design of the whole, and [docs/how-we-work.md](docs/how-we-work.md). `nogit.JJ_Scratchpad.md` holds the owner's original ideas, if it is there. Treat it as background, not as settled decisions. Files that begin with `nogit.` are private and never committed.

## Language

Use English everywhere: chat replies, code, comments, docs and commit messages.

The owner is a software developer. Treat everything as technical documentation of a technical tool, as the owner has decided, 2026-12-28 and again 2026-12-31. It holds for **chat replies, documents, tickets, commit messages, code and the UI** alike.

- **Use the established technical term,** and not a plain-language paraphrase of it: "instance", "subscribe" and not "follow", "stream", "router", "fan-out", "default", "read-only", "current notifications" and not "what there is to tell", "notification log" and not "earlier".
- **An object is an instance of an object type.** A plugin instance is an instance of a plugin, and not a copy of it. Say which of the two is meant, type or instance, in every overview, table and diagram, and give the type name, such as `speech.browser@1`.
- **A diagram of a system shows runtime boundaries:** the browser, the F1 server with its plugin processes, and other processes or computers. It says whether it shows types or instances.
- **Say "type", and not "kind".** Look in the `_Avoid_` lines of the [glossary](GLOSSARY.md) before you name something. When one of them forbids the established term, tell the owner instead of paraphrasing.
- **Write short, direct sentences** that say what a thing is or does: ports, calls, state, constraints. Leave out metaphors and stories.
- The UI also follows [the guide for UI texts](docs/design/ui-texts.md).

## Code style

- No formatter or linter has been chosen yet. Match the surrounding code, and leave the choice of tool to the user.
- Vue components use the Composition API with `<script setup lang="ts">`. Do not use the Options API.
- Use clear, unabbreviated names.
- Names follow the rules for [language](#language).
- Start every class with a short introduction: what it does and how it is used. Do the same for what plays the role of a class here, such as an interface together with the `create...` function that makes it.
- Comment functions too, and complex parts inside them, when it helps the reader. Explain purpose, use and reasons, and do not repeat what the code already says.
- Do not leave commented-out code.

## Secrets

Never commit passwords or access tokens, such as the one for Home Assistant. Those of plugins are set in Admin and are in `data`, and others are in `.env`. Git ignores both. Never print them.

## Addresses

As far as possible and practical, the address that the browser shows leads to the same view when somebody copies it and follows it later. A new view, tab or window therefore has its place in the address from the start. See [the main frame](docs/design/main-frame.md#the-address-shows-the-same-view).

## Times, dates and units

The owner decided it for everything in F1, whatever the language of the browser or the computer is. See [the main frame](docs/design/main-frame.md#times-dates-and-units).

- A moment is written as year, month and day, and then the time in the 24-hour system: `2026-12-26 14:05:09`. Pages use the functions of the SDK, such as `momentText`, and never `toLocaleString`.
- Units are metric, such as °C, m, kg and km/h.

## Progress

Everything that can take longer than 1 second shows a progress indicator, as the owner has decided, 2026-12-31. Use `ProgressText`, and say why when it fails. See [the look](docs/design/look.md#progress).

## Module borders

- Packages and plugins import each other only through their public entry point, never through internal files.
- Core never depends on a plugin.
- The folders are `framework/`, `plugins/` with the generic ones, and `apps/` with what belongs to one app. The framework uses nothing in the other two, and a generic plugin uses nothing in `apps/`. `tools/test/borders.test.ts` checks it.
- A plugin depends only on SDK packages, never on the core or on another plugin.

## Plugins

Follow the [guide for plugin developers](docs/plugin-guide.md) when you make or change a plugin, instead of what another plugin happens to do. Correct the guide in the same piece of work when it is missing something or is wrong.

## Ways of working

### Lead the work

The user makes the decisions, and you run the process. [docs/how-we-work.md](docs/how-we-work.md) describes it in full, and says what is written where.

- Start a session by reading `plan/README.md` and `plan/questions.md`. Say which step the project is at and what you suggest doing next. The owner starts each one with "Continue with F1". Then also say what was built last and is to be tried, and ask the open questions for what comes next, explained so that they can be answered without the earlier session, each with a suggested answer. Build nothing before the owner has answered.
- Commit each finished piece of work and push it to the GitHub repo without asking. The repo is public, so nothing private goes in it. Push directly on `main`, so that the user sees it right away. Only commit when the type check and the [tests that the change can affect](#test-first) pass.
- Ask before moving to the next step, publishing anything where others can see it, adding a dependency, choosing a tool, or changing what F1 may do in the real home, such as a new command to Home Assistant.
- Say when it is a good time to start a new session, and make sure first that the repo holds everything the next one needs, also the open questions in `plan/questions.md`.
- Record decisions as they are made. What is only said in the chat is lost.
- Turn the user's feedback into a ticket before changing anything, one line for each point. Add what is put off to "Later" in `plan/README.md` in the same turn.
- Write a status in one place only: that of a part in `plan/README.md`, and that of a ticket in the table of its spec.

### Design before code

Before implementing a new package, protocol or public interface, agree on the design with the user and record it in `docs/design/`.

- Decisions that are hard to change go in `docs/decisions/`, numbered `0001-slug.md`, `0002-slug.md` and so on.
- Domain terms go in `GLOSSARY.md` in the root, and those that only one app has in the `GLOSSARY.md` of that app. Use those terms in code and docs.
- Create these files when there is something to put in them. Read the relevant ones before you work in an area.

### Test-first

- Start every feature and bug fix with a failing test, then make it pass. Run tests with `bun run test`, which takes the paths of files too, and the type check with `bun run check`.
- After a change to the page or the UI of a plugin, also run `bun run test:browser`, which tries the finished page in Edge. `bun run test:browser explorer-panel` runs one part. Then take pictures of the page with `bun run pictures <steps>` and look at them, since tests do not see that something is cut off or ugly. The steps are in `tools/pictures`, and a path to a temporary file with steps works too.
- Before a commit, run `bun run verify`, as the owner decided 2027-01-01. It runs the type check and the tests that the change since the last push can affect, says why each runs, and runs nothing when only documents have changed. A change to `framework/` affects everything. `bun run verify speech` runs the tests of one plugin or app, and `bun run verify all` runs everything.
- A browser test says in its first line which plugins it is about, such as `// @plugins explorer, flow`, or `// @plugins none` when it is only about the main frame. `verify` leaves it out when the change affects none of them, so name all that it uses. One without the line always runs. Another test that reads files from all over the repo has `// @always`.
- GitHub runs all tests after each push that changes F1, on Linux, and publishes the Docker image only when they pass. Look up the last run before each commit and at the start of a session, with `gh run list --limit 5`. One that failed is corrected first.
- The tests with a browser and `verify` use only half of the processor and a low priority, with `leaveRoom` in `tools`, since the owner works on the same computer. Run nothing else beside `verify`.
- No test depends on how fast the computer is, as the owner has decided, 2026-12-28. One that fails only under load is a bug, in the test or in F1, and is not just run again.
  - Wait for what says that it is ready: a promise, a condition with `until`, or `settle`, which waits until F1 has done everything that was sent. On a page, `waitFor`, `waitUntil` and `standStill`. Do not sleep for a time and hope that it was enough.
  - When F1 itself waits for a time, let the test decide when it has passed: `holdTimers` of `@f1/test-hub`, and `page.holdTimers` in a browser.
  - Do not demand that something is done within a time. Test what makes it fast, such as how often something is read. The only limits are those that end a test that hangs, and they are long. `bun run test` sets that of a test, while `bun test` by itself has one of 5 seconds, which Bun lets nobody change in a file.
  - A short sleep is allowed only to see that nothing more happens, since a slow computer cannot make that fail.
  - `F1_THREADS=2 bun run verify all` runs everything as on a slow computer. Use it after a change to how tests wait.
- The files of tests are in `Framework1.tests` next to the repo, also the output of `verify` and the pictures. `slow-moments.txt` there says when the computer was slow while tests ran. Look in it when the owner says that it froze.
- Tests are in a `test` folder next to the package's `src` folder. The protocol, the hub, the Core DB and the SDK are tested together, in `framework/test-hub/test`.
- A shared type that has been released is never changed in what it means, since homes have saved it. It gets a new version, which is added to `released-shared-types.json`: in `framework/test-hub/test` for those of `@f1/sdk`, and in `apps/home/sdk/test` for those of `@home/sdk`. Tests begin without saved data, so they do not notice it otherwise.
- Work is done when the tests and the type check pass. If you could not run them, say so.

## Skills

The project's skills are few on purpose. Use them when the task matches. If your tool does not load them by itself, read `.claude/skills/<name>/SKILL.md` instead of calling a skill.

| Skill | Use it when |
| --- | --- |
| `codebase-design` | Designing or improving a module's interface, or deciding where a seam goes |
| `diagnosing-bugs` | Something is broken, failing or slow |
| `domain-modeling` | Discussing terminology, or editing `GLOSSARY.md` or an ADR |
| `grilling` | The user wants a plan or idea stress-tested |
| `planning` | A design becomes a spec and tickets, feedback becomes tickets, or something is put off |
| `prototype` | A design question needs throwaway code to answer it |
| `research` | A topic, API or set of docs needs investigating |
| `standards-and-spec-review` | Reviewing a branch, a PR or work in progress |
| `tdd` | Building a feature or fixing a bug test-first |

When you add, rename or remove a skill, update this table and the one in `docs/how-we-work.md`.
