# Agents design

**Proposed 2026-12-27, and not approved or built yet.** An AI agent, such as Claude Code, can look around in F1 and make dashboards, flows and scripts. The owner asked for it. What is open is in the [questions](../../plan/questions.md#to-decide).

F1 offers this with an **MCP server**. MCP, the Model Context Protocol, is a common way to give an agent tools, so any agent that knows it can be used. F1 has no agent of its own, and calls no AI service.

## What it is for

- "Make a dashboard for the tablet in the kitchen, with the lamps, the temperature and the power."
- "Turn off the lamps in the office when nobody has moved for 10 minutes." The agent draws a flow, and the owner looks at it and deploys it.
- "Write a script that finds the cheapest three hours", as a script type that any flow can use.
- "Why did the lamp in the hall turn on last night?" The agent looks at links, flows and history.

## The main lines

```
Agent --- MCP over HTTP, with a key ---> plugin "agents" --- one client for each agent ---> hub
                                          tools, access                                     approval, administrator
```

1. **It is a plugin,** `agents`, with a plugin server and a little UI. It listens on a port of its own, since a plugin cannot answer on the port of F1.
2. **Each agent is a client of its own,** such as `client/agent-claude`. The plugin has a connection to the hub for each. An administrator approves it in Admin like any other client, and can disable or withdraw it. The Explorer shows what it has used.
3. **Each plugin tells what an agent can do with it.** The plugin `agents` knows nothing about flows or dashboards.

### Why not one client for all

Nearly every call that makes something is [for administrators](protocol.md#calls-that-are-for-administrators). An installed plugin is not one, and cannot be made one. With a client for each agent, the core needs no change, and one agent can be shut out without the others.

The client must be approved as an administrator, and could then do everything that one can. The plugin therefore keeps the connection to itself and sends only what the access of the agent allows. The agent gets another key, which works only for the MCP server.

## Access

Each agent has a level, chosen by an administrator. Each level includes those above it.

| Level | The agent can |
| --- | --- |
| Look | Find objects, and read values, history, flows, scripts and dashboards |
| Make | Also make and change drafts of flows, new versions of script types, dashboards and folders |
| Run | Also deploy, restart and disable flows, and give the nodes that run a new version of a script type |
| Control | Also set inputs and make calls on devices, such as turning on a lamp |

- **A new agent begins with Make.** It can then prepare everything, and nothing in the home changes before the owner presses "Deploy".
- **Run is more than it seems.** A script can do whatever the computer lets it, so an agent that deploys scripts can use the files and the network of that computer.
- **An agent can be misled by what it reads,** such as a text on a web page or the name of a device. The levels are checked by the plugin, so they hold also then.
- **No level gives** approving clients, configuration, secrets, backups, updating F1, disabling plugins, or removing flows, script types and dashboards. The owner does that on the page.

### What leaves the home

What an agent reads is sent to the service that runs it. Secrets are never shown, not even to administrators. An administrator can also choose plugins whose objects no agent sees, such as TeamSpeak, which has names of people.

## Tools

An agent works better with few tools that fit the task than with one for each call in F1.

### Common to all of F1

| Tool | Does | Level |
| --- | --- | --- |
| `find_objects` | Finds objects by text, type, room or plugin, with a short line for each | Look |
| `read_object` | Ports with their types, units and values, tags and links | Look |
| `read_history` | An output during a time, made shorter when there is much | Look |
| `set_input`, `call` | What they say, on devices | Control |

### Flows and scripts

| Tool | Does | Level |
| --- | --- | --- |
| `read_flow_guide` | How a drawing and a script are written, all blocks with their settings and ports, and examples | Look |
| `read_flow` | The drawing that runs and the draft, whether it runs, errors, and the latest lines of the log | Look |
| `check_flow` | Says all that is wrong with a drawing, and saves nothing | Look |
| `save_flow_draft` | Makes a flow, or saves the draft of one | Make |
| `save_script_type` | Makes a script type, or a new version of one | Make |
| `deploy_flow` | Lets the draft run | Run |

### Dashboards

| Tool | Does | Level |
| --- | --- | --- |
| `read_dashboard_guide` | The formats, the grid, the types of cards and examples | Look |
| `read_dashboard` | What is on it | Look |
| `save_dashboard` | Makes a dashboard, or changes one | Make |

Each tool that saves something returns the address of the result on the page, so that the owner can open it.

## How a plugin tells about its tools

A plugin announces an object with a new shared type, such as `flow/for-agents`. It has a guide in text and a list of tools. Each tool has a name, a description, arguments described with [value types](../architecture.md#value-types), its level, and the call that it makes. The plugin `agents` makes the MCP tools from that.

- **A new plugin gets tools without a change elsewhere,** and those of a disabled plugin disappear.
- **The rules for a flow stay in the flow plugin,** beside the code that checks them.
- **A plugin that says nothing can still be used** with the common tools.

## What the other plugins need

- **Flows: a check that says all that is wrong,** as a call. Mistakes in the code of a script are found today only by the editor in the browser. The first version checks what the flow engine checks, and the owner sees the rest when the script is opened.
- **Dashboards: a guard against overwriting,** as `basedOn` of a flow. Saving a dashboard today replaces what somebody else saved meanwhile.
- **Dashboards: one step back.** They have no draft, so a change is seen at once on every screen. The latest layout before an agent changed it is kept, and a button brings it back.

## On the page

Admin has the agents, each with its level, when it was last used and what it changed. "Add an agent" asks for a name, and shows a key once together with the line that connects Claude Code:

```
claude mcp add --transport http f1 http://localhost:4101/mcp --header "Authorization: Bearer <key>"
```

The key is saved only as a hash.

## Security of the connection

- **Only the computer that runs F1 can connect at first,** on `127.0.0.1`. An agent on another computer needs it opened to the home network, which can be a setting later. Agents that run in the cloud, such as those in the Claude app, would need F1 on the internet with HTTPS, and are left out.
- **Every request needs the key,** and one that comes from a web page of another origin is refused, as the [specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) demands.

## The library

Proposed: the official `@modelcontextprotocol/server`, version 2.6.0 on 2026-12-27, which needs `zod`. According to its [documentation](https://ts.sdk.modelcontextprotocol.io/v2/) it runs in Bun and also serves agents that know only the versions of MCP from 2025. That is to be tried first. The protocol is still changing, so writing our own would be work without end.

## In which order

1. The plugin with keys, access, and the common tools for looking
2. Dashboards, which cannot do any harm to the home
3. Flows and scripts, as drafts
4. Run and Control

## Not in this part

- An agent or a chat inside F1
- A block in flows that asks an AI
- Making plugins. That is done in the repo
