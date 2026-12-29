# Orchestrator design

**Proposed 2026-12-29, and not approved or built yet.** An app on the framework that shows and controls AI agents. What is open is in the [questions](../../plan/questions.md#to-decide), and the facts about the programs are in the [research](../research/agent-harnesses.md).

## Decided by the owner

2026-12-29:

- **One agent leads, and starts others by itself.**
- **The focus is on seeing and controlling the harnesses,** which are objects in F1.
- **Pi comes first,** then Claude Code, GitHub Copilot and others.
- **Local models can be used too.**
- **The design is agreed before anything is built.**
- **Agents come from a plugin that is a factory,** as was [decided earlier](framework-and-apps.md#an-orchestrator-that-needs-a-new-agent).

Later the same day, in a talk about the first proposal and in the owner's own notes:

- **Nothing is implemented yet.** The questions come first.
- **An agent definition is not an agent instance.** A harness takes a definition and makes an instance of it. Both are objects.
- **Harnesses** can be Pi, Claude Code and GitHub Copilot, and also the owner's own: made with the SDK of Claude or Copilot, or a simple one that is written for F1.
- **Whether one agent leads is up to the configuration,** such as a project manager that starts others. This replaces that one agent always leads.
- **A team is configured in an editor,** as a graph. One example is software: project manager, spec writer, developer, tester and CI/CD. Another is a business: finding leads, writing posts, making videos and experts.
- **A board in the style of Kanban** shows what is pending, what is being worked on and the results. **A time line** that shows what has been done is a possible third view.
- **Speech:** speech to text and text to speech, with the microphone and speakers of the browser. The owner will say more.
- **It runs on the home server,** and F1 starts and stops the harnesses.
- **Hybrid orchestration:** agents can hand work to each other by themselves, but it goes through F1, which has the rules.
- **Agents for programming and for other work.**
- **What is saved is in the Core DB,** and the objects, events and subscriptions of F1 are used as they are.

**The rest of this page is the first proposal, from before this.** It is revised when the [questions](../../plan/questions.md#to-decide) are answered.

## Words

| Word | Means |
| --- | --- |
| **Harness** | A program that runs agents, such as Pi or Claude Code. Each has a plugin |
| **Agent** | One that a harness runs, with a model, a folder, a task and a conversation. It is an object |
| **Leader** | An agent that may start others |
| **Worker** | An agent that a leader has started |

## The main lines

```
page ----- hub ----- plugin "pi" ---------- Pi, one program for each agent ----- a model in the cloud or on the computer
            |------- plugin "claude" ------ Claude Code
            '------- plugin "orchestrator"  the views, the limits, and the tools of a leader
```

1. **It is an app of its own,** `apps/orchestrator`, beside Home 1. It has its own data and port, and runs on the computer where the projects are.
2. **Each harness is a plugin** with a call `create`. All their agents have the same shared type, so the page and a leader do not need to know which harness it is.
3. **F1 speaks to each harness in its own way,** and not through ACP. Pi can then be sent a message while it works. A plugin for ACP can come later, for harnesses that know it themselves.

## An agent as an object

Such as `pi/agent-3`, with the shared type `agent@1` of the app.

| Port | What it is |
| --- | --- |
| Output `status` | Starting, working, waiting for an answer, idle, stopped or failed |
| Output `doing` | What it does now, in a few words, such as "Edits src/app.ts" |
| Output `question` | What it asks, with the choices, while it waits |
| Outputs `tokens`, `cost`, `context` | What it has used, and how full its context is |
| Output `conversation` | The latest messages and tools. It is on demand, so it is sent only while somebody looks |
| Input `model` | Which model it uses |
| Call `send` | A message, either now or when it is done |
| Calls `answer`, `interrupt`, `stop`, `remove` | What they say |
| Tags `project`, `leader` | Which project it belongs to, and which agent started it |

Since these are ordinary objects, history, notifications, dashboards and flows work with them from the start: a notification when an agent waits, or a graph of what a day has cost.

## Leading

A leader gets five tools: start an agent, list its agents, read what one has done, send to one, and stop one. It is told when a worker is done or asks something.

- **The tools belong to the plugin `orchestrator`,** as calls with the type `mcp-tools@1`. Each harness plugin hands them to its agents in the way that its harness knows: an extension for Pi, MCP for Claude Code.
- **A leader reaches only the agents that it has started.**
- **Limits stop it from running away:** how many agents there are at once, no workers of workers at first, and an amount of tokens for the whole. A button stops them all.

## What an agent may do

An agent can do what the user account can do, and Pi asks about nothing. The plugin therefore gives Pi an extension that stops each tool and asks F1.

| Level | Asks before |
| --- | --- |
| Careful | Each command, and each change of a file |
| Usual | Each command, and changes outside its folder |
| Free | Nothing |

A worker never gets a freer level than its leader. The question is shown on the agent and as a notification. **This is no sandbox:** a command that is approved can do anything.

## What is seen

- **The overview:** the leader and its workers as a tree of cards, with status, what each does now, the model, and what it has used. Those that wait for an answer stand out.
- **One agent:** the conversation as it is written, with tools folded together, a field to write in, and buttons to answer, interrupt and stop.
- **A time line:** who worked when, and who waited for whom.

How it looks is chosen from a prototype with made-up agents, before the real thing is built.

## Where the framework may lack something

- **A conversation** grows while it is written, and an output is a whole value. Sending only what is new may need [streams](../architecture.md), which are not built.
- **After a restart of F1** the programs are gone, but the harnesses have saved the conversations, so an agent goes on from its session.

## In which order

1. A prototype of what is seen
2. Pi: one agent that is started, followed, written to, answered and stopped
3. A leader with workers
4. Claude Code, and then Copilot
