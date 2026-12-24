# Framework1

Framework1, or F1 for short, is a plugin-based framework in which everything that runs is a live, typed object: a lamp, a script in a flow, a plugin. Plugins run on their own and share their objects through a central hub.

This page is the readers guide. It says where to find what.

## Where to look

| Question | Read |
| --- | --- |
| **How far are we?** | The [plan](docs/plan.md) |
| **What is next, and what is put off until later?** | The list [Next](work/README.md#next) |
| **Which tickets are there, and which are done?** | The [work list](work/README.md) |
| **How does F1 work?** | The [architecture](docs/architecture.md), which links to the design of each part |
| **What does a word mean?** | The [glossary](GLOSSARY.md) |
| **Why was it decided like this?** | The [decisions](docs/adr/), and the [research](docs/research/) behind them |
| **What is still undecided?** | The [open questions](docs/architecture.md#open-questions) and the [investigations](docs/investigations.md) |
| **How do we work together?** | [How we work](docs/workflow.md) |
| **Which rules do AI assistants follow?** | [AGENTS.md](AGENTS.md) |
| **Where did it start?** | [JJ_Scratchpad.md](JJ_Scratchpad.md), the owner's original ideas. They are background, not decisions |

## How the work is divided

| Level | What it is | Where |
| --- | --- | --- |
| **Step** | A large piece of the framework, such as step 5, the Explorer | [docs/plan.md](docs/plan.md) |
| **Part** | A step can have several parts. Each has a spec, which says what is built and how we know that it works | `work/5.1-main-frame-and-admin/spec.md` |
| **Ticket** | A small piece that is built and tested in one go | `work/5.1-main-frame-and-admin/tickets/12-the-common-look.md` |

The numbers follow the plan: `5.1` is step 5, part 1.

`docs/` describes **F1 itself** and is kept up to date. `work/` describes **the work of building it**.

## The code

| Folder | Contents |
| --- | --- |
| `apps/` | The server and the page |
| `packages/` | The core, the Core DB, the protocol, the SDK and a hub for tests |
| `plugins/` | The plugins, such as Home Assistant and the Explorer |

## Commands

| Command | What it does |
| --- | --- |
| `bun start` | Starts F1 |
| `bun run dev` | Starts F1 for development, where a change to the UI is seen at once |
| `bun run administrator-code` | Shows a code that approves a browser and makes it an administrator. Needed for the first one. After that, new browsers are approved under Admin on the page |
| `bun test` | Runs the tests |
| `bun run check` | Runs the type check |
| `bun run test:browser` | Tries the finished page in Edge |
