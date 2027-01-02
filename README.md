# Framework1

Framework1, or F1 for short, is a plugin-based framework in which everything that runs is a live, typed object: a lamp, a script in a flow, a plugin. Plugins run on their own and share their objects through a central hub.

This page is the readers guide. It says where to find what.

## The documents

`docs/` describes **F1 itself**. `plan/` describes **the work of building it**. Each goes from the whole to the details:

```
docs/                                  plan/
  architecture.md   the whole            README.md             steps, parts, and what is next
  design/           each part of F1      5.2-explorer/
  decisions/        why it is so           spec.md             what the part does, and its tickets
  research/         the facts behind       tickets/09-….md     one piece of work
  how-we-work.md                         questions.md          what is not decided yet
```

| Question | Read |
| --- | --- |
| **How far are we, and what is next?** | The [plan](plan/README.md). It is the only place that says so |
| **How does F1 hang together?** | The [architecture](docs/architecture.md) |
| **How does one part of it work?** | Its design: [Core DB](docs/design/core-db.md), [protocol](docs/design/protocol.md), [SDK](docs/design/framework-sdk.md), [main frame](docs/design/main-frame.md), [the look](docs/design/look.md) (proposed), [Explorer](docs/design/explorer.md), [History](docs/design/history.md), [dashboards](docs/design/dashboards.md), [self-filling cards](docs/design/self-filling-cards.md), [dashboards in a format](docs/design/dashboard-aspect-ratios.md), [card types from plugins](docs/design/card-types.md) (proposed), [object UI](docs/design/object-ui.md), [flows](docs/design/flows.md), [script types](docs/design/script-types.md), [script API](docs/design/script-api.md) (partly proposed), [code editor](docs/design/code-editor.md), [node UI](docs/design/node-ui.md), [drawing area](docs/design/drawing-area.md) (proposed), [export and import](docs/design/export-and-import.md), [backup](docs/design/backup.md), [updating](docs/design/updating.md), [notifications](docs/design/notifications.md), [Docker](docs/design/docker.md), [MCP](docs/design/mcp.md), [the orchestrator](docs/design/orchestrator.md), [speech](docs/design/speech.md) and [its interface](docs/design/speech-interface.md), [video](docs/design/video.md) (proposed), [audio routing and agents in flows](docs/design/talking.md), [audio overview](docs/design/sound-overview.md) (agreed, not built), [roles](docs/design/roles.md) (agreed, not built), [access control](docs/design/access-control.md) (agreed, not built), [model providers](docs/design/model-providers.md), [words in the UI](docs/design/ui-texts.md), [Home Assistant](docs/design/home-assistant.md), [TeamSpeak](docs/design/teamspeak.md) |
| **How do I use it?** | The guide to [agents and teams](docs/agents-guide.md) in Agents 1, and how F1 is [installed on a server](docs/docker-guide.md) |
| **How do I make a plugin?** | The [guide for plugin developers](docs/plugin-guide.md) |
| **Why was it decided like this?** | The [decisions](docs/decisions/), and the [research](docs/research/README.md) behind them |
| **What does a word mean?** | The [glossary](GLOSSARY.md) |
| **What is still undecided?** | The [open questions](plan/questions.md) |
| **How do we work together?** | [How we work](docs/how-we-work.md). The rules for AI assistants are in [AGENTS.md](AGENTS.md) |

## The code

| Folder | Contents |
| --- | --- |
| `framework/` | The protocol, the Core DB, the core, the SDK, the server, the main frame and a hub for tests |
| `plugins/` | The generic plugins, such as the Explorer and Flows, which any app can use |
| `apps/home/` | The app that runs in the home of the owner: which plugins it has, those that are its own, its tests in a browser, and F1 and Caddy in containers. The [guide](docs/docker-guide.md) tells how it is installed on a server |
| `apps/orchestrator/` | Agents 1, in which AI agents work together in teams. The agents themselves come from the generic plugins `orchestrator`, `pi` and `simple-harness` in `plugins/`, which Home 1 can use too. The [guide](docs/agents-guide.md) tells how it is used, the [design](docs/design/orchestrator.md) says what it is to be, and the [plan](plan/14.1-the-orchestrator/spec.md) how far it is |
| `apps/print-shop/` | A small made-up app that has nothing to do with homes. The tests use it, and it is an example of what an app can have of its own |
| `tools/` | What helps when F1 is developed, such as running all tests and taking pictures of the page |

## Commands

| Command | What it does |
| --- | --- |
| `bun start` | Starts F1. When there is a new version, an administrator can [restart it from the page](docs/design/updating.md) |
| `bun run dev` | Starts F1 for development, where a change to the UI is seen at once |
| `bun start --template` | Also starts [the plugin template](docs/design/object-ui.md#the-plugin-template), which has made-up objects and is what a new plugin is made from. `bun run dev --template` does the same |
| `bun run agents` | Starts Agents 1 at `http://localhost:4300`, with data of its own. Home 1 can run at the same time |
| `bun run print-shop` | Starts the made-up app at `http://localhost:4200`, with data of its own. Home 1 can run at the same time |
| `bun run administrator-code` | Shows a code that approves a browser and makes it an administrator. The first browser of a new installation needs none. For another app than Home 1, give its file, such as `bun run administrator-code apps/print-shop/src/app.ts`. New browsers are approved under Admin on the page |
| `bun run test` | Runs the tests |
| `bun run check` | Runs the type check |
| `bun run test:browser` | Tries the finished page in Edge |
| `bun run test:docker` | Makes the image and tries F1, the updater and Caddy in containers. It needs Docker, and is no part of `verify` |
| `bun run verify` | Runs the type check and the tests that the change since the last push can affect, several at the same time. `bun run verify all` runs all tests, and `bun run verify speech` those of one plugin or app |
| `bun run load "with Brave"` | Measures in about a minute how much longer tests take when they run gently, and what other programs use of the processor. The name is for comparing with the next time |
| `bun run pictures dashboards` | Takes pictures of the page with a made-up home, following the steps in `tools/pictures/dashboards.ts` |
