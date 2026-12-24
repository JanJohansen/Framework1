# Framework1

Shared instructions for every AI coding assistant in this repo.

Framework1, F1 for short, is a plugin-based framework in a TypeScript monorepo: a Bun backend, a Vue frontend, and a small core that loads nearly everything else as plugins. Plugins and other clients can run in their own processes and share live, typed objects through a central registry.

It is built one ticket at a time. [README.md](README.md) is the guide to all documents. The most important ones are [docs/plan.md](docs/plan.md) with the steps and where the project is, [work/README.md](work/README.md) with every ticket and its status, and [docs/architecture.md](docs/architecture.md) with the current design and the open questions. [JJ_Scratchpad.md](JJ_Scratchpad.md) holds the owner's original ideas. Treat it as background, not as settled decisions.

## Language

Use English everywhere: chat replies, code, comments, docs and commit messages.

## Code style

- No formatter or linter has been chosen yet. Match the surrounding code, and leave the choice of tool to the user.
- Vue components use the Composition API with `<script setup lang="ts">`. Do not use the Options API.
- Use clear, unabbreviated names.
- Start every class with a short introduction: what it does and how it is used. Do the same for what plays the role of a class here, such as an interface together with the `create...` function that makes it.
- Comment functions too, and complex parts inside them, when it helps the reader. Explain purpose, use and reasons, and do not repeat what the code already says.
- Do not leave commented-out code.

## Secrets

Never commit passwords or access tokens, such as the one for Home Assistant. Keep them in `.env`, which Git ignores, and never print them.

## Module borders

- Packages and plugins import each other only through their public entry point, never through internal files.
- Core never depends on a plugin.
- A plugin depends only on SDK packages, never on the core or on another plugin.

## Ways of working

### Lead the work

The user makes the decisions, and you run the process. [docs/workflow.md](docs/workflow.md) describes it in full.

- Start a session by reading `docs/plan.md` and the open questions in `docs/architecture.md`. Say which step the project is at and what you suggest doing next.
- Commit each finished piece of work and push it to the private GitHub repo without asking, directly on `main`, so that the user sees it right away. Only commit when the tests and the type check pass.
- Ask before moving to the next step, publishing anything where others can see it, adding a dependency or choosing a tool.
- Say when it is a good time to start a new session, and make sure first that the repo holds everything the next one needs.
- Record decisions as they are made.
- Add what is put off until later to the list "Next" in `work/README.md` in the same turn. Something that is only said in the chat is lost.
- When a ticket starts or is finished, update its status in the ticket itself and in `work/README.md`, and "Where we are" in `docs/plan.md`.

### Design before code

Before implementing a new package, protocol or public interface, agree on the design with the user and record it in `docs/`.

- Architecture decisions go in `docs/adr/`, numbered `0001-slug.md`, `0002-slug.md` and so on.
- Domain terms go in `GLOSSARY.md` in the root. Use those terms in code and docs.
- Create these files when there is something to put in them. Read the relevant ones before you work in an area.

### Test-first

- Start every feature and bug fix with a failing test, then make it pass. Run tests with `bun test`, and the type check with `bun run check`.
- After a change to the page or the UI of a plugin, also run `bun run test:browser`, which tries the finished page in Edge. `bun run test:browser lamps` runs one part.
- Tests are in a `test` folder next to the package's `src` folder. The protocol, the hub, the Core DB and the SDK are tested together, in `packages/test-hub/test`.
- Work is done when the tests and the type check pass. If you could not run them, say so.

## Skills

The project's skills are in `.claude/skills/<name>/SKILL.md`. If your tool does not load that folder by itself (Google Antigravity does not), use the skills like this:

1. When a task matches a row in the first table, read that `SKILL.md` before you start, and follow it.
2. Paths inside a skill are relative to that skill's folder.
3. Where a skill says to call the Skill tool with a name, or writes `/<name>`, read `.claude/skills/<name>/SKILL.md` instead.
4. Where a skill asks for sub-agents and you have none, do those steps yourself, one at a time.

Use these when the task matches:

| Skill | Use it when |
| --- | --- |
| `codebase-design` | Designing or improving a module's interface, or deciding where a seam goes |
| `diagnosing-bugs` | Something is broken, failing or slow |
| `domain-modeling` | Discussing terminology, or editing `GLOSSARY.md` or an ADR |
| `grilling` | The user wants a plan or idea stress-tested |
| `prototype` | A design question needs throwaway code to answer it |
| `research` | A topic, API or set of docs needs investigating |
| `standards-and-spec-review` | Reviewing a branch, a PR or work in progress |
| `tdd` | Building a feature or fixing a bug test-first |

Suggest these when they fit, but start them only after the user says yes or asks for them by name:

| Skill | What it does |
| --- | --- |
| `grill-with-docs` | Interviews the user about a plan and records ADRs and glossary terms |
| `handoff` | Summarises the conversation for another agent |
| `improve-codebase-architecture` | Scans the codebase for design improvements and reports them |
| `setup-matt-pocock-skills` | Sets up the issue tracker and docs layout that other skills use |
| `to-spec` | Turns the conversation into a spec |
| `to-tickets` | Splits a plan or spec into tickets |
| `wayfinder` | Maps work too big for one session as decision tickets |

When you add, rename or remove a skill, update these tables.

## Agent skills

### Issue tracker

Specs and tickets are files in `work/<step>.<part>-<slug>/`, and `work/README.md` lists them all. GitHub Issues and pull requests are not used. See `docs/agents/issue-tracker.md`.

### Domain docs

Single context: one `GLOSSARY.md` in the root and one `docs/adr/`. See `docs/agents/domain.md`.
