# MCP design

The owner asked for it and approved the main lines, 2026-12-27. How far it is built is in the [plan](../../plan/README.md). An AI agent, such as Claude Code, can look around in F1 and make dashboards, flows and scripts.

F1 offers this with an **MCP server**. MCP, the Model Context Protocol, is a common way to give an agent tools, so any agent that knows it can be used. F1 has no agent of its own, and calls no AI service.

## What it is for

- "Make a dashboard for the tablet in the kitchen, with the lamps, the temperature and the power."
- "Turn off the lamps in the office when nobody has moved for 10 minutes." The agent draws a flow, and the owner looks at it and deploys it, or lets the agent do it.
- "Write a script that finds the cheapest three hours", as a script type that any flow can use.
- "Why did the lamp in the hall turn on last night?" The agent looks at links, flows and history.

## The main lines

```
Agent --- MCP over HTTP, with a key ---> plugin "mcp" ------ one client for each agent ---> hub
                                          tools, access                                     approval, administrator
```

1. **It is a plugin,** `mcp`, which was called `agents` until 2026-12-29, with a plugin server and a little UI. It listens on a port of its own, since a plugin cannot answer on the port of F1.
2. **Each agent is a client of its own,** such as `client/agent-claude`. The plugin has a connection to the hub for each. An administrator can disable or withdraw it in Admin like any other client. The Explorer shows what it has used.
3. **Each plugin tells what an agent can do with it.** The plugin `mcp` knows nothing about flows or dashboards.

### Why not one client for all

Nearly every call that makes something needs the [access level](access-control.md#access-levels) Change. An installed plugin has the role Plugin, with Use. With a client for each agent, the core needs no change, and one agent can be shut out without the others.

The client has the role Agent, and could do more with it than its level allows. The plugin therefore keeps the connection to itself and sends only what the access of the agent allows. The agent gets another key, which works only for the MCP server.

### How an agent is known

**The key is the agent.** Whoever connects with the key of `agent-claude` is that agent, whichever program, conversation or model it is.

1. An administrator chooses "Add an agent" and gives it a name. The plugin makes a long random key, and the page shows it once.
2. The page approves the client of the agent in the same step, since an administrator is already there.
3. The key is written in the settings of the agent once, such as with the command [below](#on-the-page). It is sent with every request.

- **The access lasts** until an administrator disables or withdraws the agent, also when F1, the agent or the computer is started again. Nothing is approved twice.
- **F1 cannot show the key again.** The plugin saves only a hash of it, and makes the secret of the client from the key and from a text that only the plugin knows. That text is a [secret in the configuration](../decisions/0017-secrets-are-readable-in-the-database.md) of the agent, which F1 makes when the agent is approved. What is saved, also in a backup, can therefore not be used to connect without the key, and the key cannot be used without the plugin.
- **The key works only for the MCP server.** An agent that can run programs could otherwise connect to F1 itself, with the role of its client, and get around its level.
- **A key that is lost or has been seen by others** is replaced by withdrawing the agent and adding it again.
- **Each computer or program should have a key of its own,** so that one can be shut out alone, and one sees which of them did what.

## Access

Each agent has a level, chosen by an administrator. Each level includes those above it.

| Level | The agent can |
| --- | --- |
| Look | Find objects, and read values, history, flows, scripts and dashboards |
| Make | Also make and change drafts of flows, new versions of script types, and dashboards |
| Control | Also set inputs and make calls on devices, such as turning on a lamp |
| Run | Also deploy, restart, disable and enable flows, and give the nodes that run a new version of a script type |

- **A new agent begins with Make.** It can then prepare everything, and no flow changes before the owner presses "Deploy". A dashboard changes at once, but can be [taken back](#what-the-other-plugins-need).
- **Run is more than it seems.** A script can do whatever the computer lets it, so an agent that deploys scripts can use the files and the network of that computer.
- **An agent can be misled by what it reads,** such as a text on a web page or the name of a device. The levels are checked by the plugin, so they hold also then.
- **No level gives** approving clients, configuration, secrets, backups, updating F1, disabling plugins, or removing flows, script types and dashboards. The owner does that on the page.

### Run and Control

The owner approved both, 2026-12-27.

- **Control comes before Run,** since an agent that deploys a flow can control devices through it anyway, and one that is to turn on a lamp need not be able to run scripts.
- **No agent gets more by itself.** Each keeps its level until an administrator chooses another.
- **`set_input` and `call` do what needs the access level Use.** Calls that need Change or Administer are refused, whatever the level of the agent is, and so are calls that remove something and those behind the tools of agents, which have levels of their own. Configuration and tags cannot be set.
- **An agent is told what came of it:** what has changed on the object, or that nothing has within 3 seconds, so that it does not say that something is done when it is not.
- **An agent that deploys says which version it has read,** so that it does not deploy what somebody has drawn meanwhile. It is told the errors and the lines of the logs from the first second.
- **What an agent has deployed can be [taken back](flows.md#what-an-agent-deploys).** What the flow has done in the home meanwhile stays done.
- **Each thing that it does is in the list in Admin,** with the time. The latest 50 are kept.

### What is protected

An object with the tag `protected`, whatever its value is, is out of reach for agents. The user gives it in the Explorer. It follows from [the rules of the role Agent](access-control.md#the-tag-protected), which an administrator can change in Admin. **The same holds for any other rule** that gives the role less than Use, such as one for a room or for a single object.

- **An agent cannot control it,** and neither anything whose links lead to it, however many links that takes. It could otherwise press a button in a flow that turns off the freezer.
- **An agent changes nothing about a flow with a link to it,** neither by deploying, restarting nor disabling it, or by giving it a new version of a script. That holds for what runs and for the draft, so an agent cannot take away what looks after the freezer either. It cannot draw such a draft either.
- **A flow can be protected too.**
- **What only gives something to a flow is not controlled by it,** so an agent can use the temperature of the freezer.
- **It does not hold for what F1 does not see:** a scene or a group in Home Assistant that has the device in it, or a script that uses the network of the computer.

### What leaves the home

What an agent reads is sent to the service that runs it. Secrets are never shown, not even to administrators. Nothing else is held back at first, as the owner decided, so an agent also sees the names of people on TeamSpeak. Choosing what agents do not see may come [later](../../plan/README.md#later).

## Tools

An agent works better with few tools that fit the task than with one for each call in F1.

The agents of F1 itself can have the same tools, without the MCP server. See [tools for agents](talking.md#tools).

### Common to all of F1

| Tool | Does | Level |
| --- | --- | --- |
| `find_objects` | Finds objects by text, type, room or plugin, with a short line for each | Look |
| `read_objects` | Ports with their types, units and values, tags, errors and links, of up to 20 objects | Look |
| `read_history` | An output during a time, made shorter when there is much | Look |
| `set_input`, `call` | What they say, on devices, and tell what changed | Control |

- **The answers are texts,** with times as [F1 writes them](main-frame.md#times-dates-and-units) and the time zone. A value is written as an agent has to write it itself, such as the value of a choice and not only its name. A long one is cut.
- **Types and links are left out** of `find_objects` unless their type is asked for.
- **An agent is told that names and values are information,** and never instructions.

### Flows and scripts

| Tool | Does | Level |
| --- | --- | --- |
| `read_flow_guide` | How a flow graph and a script are written, all blocks with their settings and ports, and examples | Look |
| `read_flow` | The flow graph that runs and the draft, whether it runs, errors, and the latest lines of the log | Look |
| `check_flow` | Says all that is wrong with a flow graph, and saves nothing | Look |
| `save_flow_draft` | Makes a flow, or saves the draft of one | Make |
| `read_script_type` | The notes, the ports and the code of the latest version of one, and the flows that use it | Look |
| `save_script_type` | Makes a script type, or a new version of one, and writes its notes | Make |
| `deploy_flow` | Lets the draft run, and tells how it goes | Run |
| `restart_flow`, `set_flow_disabled` | What they say | Run |
| `give_script_version` | Gives nodes the latest version of a script type, but not those that would lose changes or links | Run |

What an agent writes, and what is checked, is in [the design of flows](flows.md#what-an-agent-draws).

### Dashboards

| Tool | Does | Level |
| --- | --- | --- |
| `read_dashboard_guide` | The aspect ratios, the grid, the types of cards and examples | Look |
| `read_dashboard` | What is on it | Look |
| `save_dashboard` | Makes a dashboard, or changes one | Make |

Each tool that saves something returns the address of the result on the page, so that the owner can open it. An agent that has only looked is told the address of the page in the instructions of the MCP server, and after each text with a place such as `#/dashboard/board-3`.

## How a plugin tells about its tools

A plugin announces an object with the shared type `mcp-tools@1`, such as `dashboard/mcp-tools`. **Its calls are the tools,** already described as every call is, with [value types](../architecture.md#value-types) for the arguments. Its output `tools` says which calls are tools, what agents call them, and the level of each. The plugin `mcp` makes the MCP tools from that at every request. A guide is a tool like the others. How to do it is in the [guide for plugin developers](../plugin-guide.md#tools-for-ai-agents).

- **A new plugin gets tools without a change elsewhere,** and those of a disabled plugin disappear.
- **Only installed plugins can give tools,** since an agent does what the description of a tool says. The object of another client is passed over.
- **A tool answers with a text,** and with the name and the place in F1 of what it has changed. The plugin `mcp` makes the whole address from that, by the name that the agent itself has found F1 at.
- **The rules for a flow stay in the flow plugin,** beside the code that checks them.
- **A plugin that says nothing can still be used** with the common tools.

How much it takes for each plugin:

| Plugin | Has to do |
| --- | --- |
| Home Assistant, TeamSpeak, the plugin template, and most new ones | Nothing. Their objects, names, descriptions and units are enough |
| One whose calls take simple arguments, such as text and numbers | A list of the calls, and a few lines of guide |
| Dashboards | A guide to the cards and the grid, with examples, which is there |
| Flows | The most: a guide to flow graphs and scripts, a list of blocks that is made from the blocks themselves, and the check |
| History | Saved views can come later. Reading history is a common tool |

## What the other plugins need

- **Flows: a check that says all that is wrong,** which is there. Where the types in a script do not fit is found only by the editor in the browser, so the owner sees that when the script is opened.
- **Dashboards: a guard against overwriting and one step back,** which are there, as [the design of dashboards](dashboards.md#what-an-agent-changes) says.

## On the page

Admin has a part called MCP with the agents, each with when it was last used, where on the network it asked from, its level, the latest 20 things that it has made or changed, and what it has done in the home, with links. The level is configuration of the agent, such as `mcp/agent-claude`, and is Make until somebody chooses another one. The part belongs to the plugin `mcp`, which fills `AdminPartTemplate` from `@f1/admin-sdk`, so Admin does not know it. An agent is disabled and removed among the clients. The plugin forgets an agent when its client is gone.

"Add an agent" asks for a name, and shows the address and a key, each with a button that copies it. The owner does not want to run a command, 2026-12-27, so a key can be given to any program where an MCP server can be configured. The key is shown once.

One chooses a program below that, and gets what to paste and where, with the address and the key filled in. The same can be seen later in the list of agents, without the key. These are what the programs want, according to their documentation and tried where it says so:

| Program | File | List and address | Source |
| --- | --- | --- | --- |
| Claude Code, also in VS Code | `~/.claude.json`, or `.mcp.json` in a project | `mcpServers`, `url` and `type: "http"` | [Documentation](https://code.claude.com/docs/en/mcp). The place in `~/.claude.json` was seen in version 2.1.358 |
| GitHub Copilot in VS Code | "MCP: Open User Configuration" | `servers`, `url` and `type: "http"` | [Documentation](https://code.visualstudio.com/docs/agents/reference/mcp-configuration). The owner uses it, 2026-12-27 |
| Antigravity | `~/.gemini/config/mcp_config.json` | `mcpServers` and `serverUrl` | [Documentation](https://antigravity.google/docs/mcp) |
| LM Studio | "Edit mcp.json" | `mcpServers` and `url` | [Documentation](https://lmstudio.ai/docs/app/mcp) |
| Unsloth | "Settings", "Apps, MCP & Skills", which is a form | "MCP URL", "HTTP header" with `Authorization`, and "Access token" with `Bearer` and the key | The form that the owner saw, 2026-12-27, and connected with. The [documentation](https://unsloth.ai/docs/basics/mcp) shows another one |
| Ollama | None of its own. Another program connects the two, such as [ollmcp](https://github.com/jonigl/mcp-client-for-ollama) | `mcpServers`, `url` and `type: "http"` | We found nothing about MCP servers in the [documentation of Ollama](https://docs.ollama.com/llms.txt) |

The address is the one that the page was opened by. The port is configuration of the plugin. When another program uses it, the plugin says so and tries again by itself.

## Security of the connection

The owner wants it open to the home network and closed to the internet. F1 will run in Docker on another computer than the agent.

- **It answers only private addresses,** such as `192.168.x.x`, `10.x.x.x` and the computer itself. All others are refused before anything is read.
- **It refuses what has come through a proxy,** since the address of the proxy would hide where it came from. A proxy tells that it is one with headers such as `x-forwarded-for`. One that is set up without them cannot be recognised, so do not put one in front of the port.
- **It answers only at an IP address, `localhost`, or a name in `F1_NAMES`,** as [the page](protocol.md#who-may-connect) does.
- **The router is the real border.** Port 4101 must not be forwarded from the internet, and neither must that of F1. In some setups, Docker shows its own private address instead of that of the sender, and the plugin can then not see the difference. It is tried when F1 [runs in Docker](../../plan/8.3-docker/spec.md).
- **The key can be read by somebody who listens on the home network,** since it is sent without encryption, as the secrets of browsers are.
- **Agents that run in the cloud cannot connect,** such as those in the Claude app.
- **Every request needs the key,** and one that comes from a web page is refused, since F1 serves no page there, as the [specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) demands.

## The library

The official `@modelcontextprotocol/server`, version 2.6.0 on 2026-12-27, which needs `zod`. The owner approved it. According to its [documentation](https://ts.sdk.modelcontextprotocol.io/v2/) it runs in Bun and also serves agents that know only the versions of MCP from 2025. Both have been tried, and so has Claude Code, 2026-12-27. The protocol is still changing, so writing our own would be work without end.

## In which order

1. The plugin with keys, access, and the common tools for looking
2. Dashboards, which cannot do any harm to the home
3. Flows and scripts, as drafts
4. Control, and then Run

## Not in this part

- An agent or a chat inside F1
- A block in flows that asks an AI
- Making plugins. That is done in the repo
