# Orchestrator design

**Being discussed. Nothing is implemented, and nothing is until the owner says so.** An app on the framework in which AI agents work together in teams, and are seen and controlled. This page has what the owner has decided, and a proposal for how it works that follows from it. What is open is in the [questions](../../plan/questions.md#to-decide). The facts about harnesses are in the research on [harnesses](../research/agent-harnesses.md) and on [speech](../research/speech-models.md).

## Decided by the owner

All 2026-12-29, in several rounds. A later answer replaces an earlier one.

**The whole**

- **Agents come together in teams,** and are seen and controlled in F1. Agents are for programming and for other work.
- **Whether one agent leads is up to the configuration,** such as a project manager that starts others.
- **Hybrid orchestration:** agents can hand work to each other by themselves, but it goes through F1, which has the rules.
- **The objects, events and subscriptions of F1 are used as they are,** and what is saved is in the Core DB.
- **It runs on the home server,** and F1 starts and stops the harnesses.
- **It is called Agents 1** for now, like Home 1, and `orchestrator` in code.

**Agents and harnesses**

- **An agent definition is not an agent instance,** and both are objects.
- **An agent instance is a lasting member of a team,** with a name. Each task gets a session of its own. The harness and the model can be changed between tasks.
- **Harnesses** can be Pi, Claude Code and GitHub Copilot, and the owner's own: made with the SDK of Claude or Copilot, or a simple one that is written for F1. The type of a harness is generic enough for all of them, and for later ones.
- **The simple harness can be made before Pi,** if that makes it easier to find mistakes.
- **There are other models to fall back on** when the first one cannot be used. Local models run on the owner's computer, which has the graphics card, and a cloud model is used when it is off.

**Teams and tasks**

- **A team is drawn as a graph.** A line means that one agent may give work to another and ask it. The order of the work is the columns of the board.
- **Agents that are connected are told about each other:** who the other is, and very briefly what it can do.
- **The owner and the agents that may do so make tasks.** Another agent checks the result, and the owner approves it at first.
- **The first team is for software:** project manager, developer and tester. One for a business comes next, with finding leads, writing posts, making videos and experts.
- **A task can have a git worktree of its own, or tasks can share a folder.** Both are supported.

**Safety**

- **An agent asks before commands, and before changes outside its folder.** What reaches other people, such as a post or a mail, always asks at first. This is tried in a prototype before more is decided.
- **At most 4 agents work at once,** each task and each day has an amount of tokens, and a button stops all.

**What is seen**

- **A graph editor** for the team, and **a board** in the style of Kanban with what is pending, what is being worked on and the results. **A time line** of what has been done is a possible third view.
- **Speech:** a button is held to talk to any agent, and the answer is heard. The models run at home. It comes after the first team.

## Words

| Word | Means |
| --- | --- |
| **Harness** | A program that runs agents, such as Pi. Each type of harness has a plugin |
| **Agent definition** | What an agent is to be: its role, instructions, skills, models and permission level. It can be used in many teams |
| **Agent instance** | A member of a team, made from a definition, with a name such as "Developer 1". "Agent" alone means this one |
| **Team definition** | The graph: which agent definitions, how many of each, who may give work to whom, and the columns of the board |
| **Team instance** | A team that works on a project |
| **Project** | What a team works on: a folder, usually from a Git repo |
| **Task** | A piece of work, with a description, a column and a result |
| **Session** | One conversation in a harness, about one task |
| **Question** | What an agent waits for a person to answer: a permission, or a choice. It is not called an approval, which in F1 is what [lets in a client](protocol.md#who-may-connect) |

"Instance" is never used alone, since it means a [running copy of a plugin](../../GLOSSARY.md#clients-and-plugins).

## Proposal: the parts

```
page --------- F1 on the home server ----------- plugin "orchestrator": definitions, teams, agents, tasks and rules
                |
                |---- container for work: plugins "simple harness" and "pi", the programs of the agents, the projects
                |                                          |
                |                                          '---- models: on the owner's computer, or in the cloud
                '---- speech, later: on the owner's computer, or on the server
```

- **The plugin `orchestrator` owns everything that lasts:** definitions, teams, agents and tasks. An agent can then change harness and keep its name, its tasks and its history.
- **The plugin of a harness owns sessions.** It gets a definition, a task and a folder, and starts a session. It is a factory of sessions, as F1 was [already meant to have](framework-and-apps.md#an-orchestrator-that-needs-a-new-agent) for agents.
- **The page and the orchestrator know no harness.** All of them have the same shared type.

## Proposal: what is an object

| Object | Owner | Has |
| --- | --- | --- |
| Agent definition, team definition | Orchestrator | What is described above, as configuration that an administrator edits |
| Team instance | Orchestrator | The project, how many tokens it has used, and a call that stops all |
| Agent instance | Orchestrator | Whether it is free, working or waiting, what it does now, its task, and the harness and model that it uses |
| Task | Orchestrator | Title, description, column, who has it, who made it, what it waits for, its result and what it has used |
| Question | Orchestrator | What is asked, by whom and about which task, the choices, and a call that answers |
| Harness | Its plugin | Its models, what it can do, whether it works, and the call that starts a session |
| Session | The plugin of the harness | Its state, the model, how full its context is, and calls to send, interrupt and stop |

**Messages, tool calls and requests to a model are entries in a log,** and not objects, as the owner agreed. Each entry has a time, the agent, the task, a type that is the same for all harnesses, and what the harness itself said. The conversation, the time line and the search for a mistake all read this log.

**The states are kept apart.** An agent can be free while a task waits, and a task can wait while its session is still open.

## Proposal: a harness

A shared type, `agent-harness@1`, which is agreed when the simple harness and Pi have both been looked at, so that it does not only fit one of them.

| | What every harness does | What a harness says whether it can |
| --- | --- | --- |
| Session | Start with instructions, tools, a model and a folder. Send, interrupt and stop | Go on after a restart, get a message while it works |
| What happens | Texts, tools that begin and end, finished, failed | Texts as they are written, thoughts, tokens and cost |
| Tools | Gets those of F1, such as giving work to another | Tools of its own, such as those for files |
| Permission | **Asks F1 before each tool that needs it.** One that cannot is not used for a level that asks | |

The page then shows "not known" for what a harness does not tell, and never an empty field that looks like nothing.

**The simple harness** is a loop: it sends the conversation to a model, runs the tools that the model asks for, and sends the results, until the model is done. It talks with any model that has the usual interface of OpenAI, which local programs such as Ollama and LM Studio have. At first it has four tools besides those of F1: read a file, write a file, find in files, and run a command.

**It is recommended to make it first,** for three reasons: each step can be seen, since all of it is ours. A test can use a made-up model with fixed answers, so that teams can be tested without a real one. And it shows what a harness needs at the least. Pi comes right after, before anything is built on the type.

## Proposal: agents that know each other

Each definition has a short text, "What I can do", such as "Writes and changes TypeScript. Give me one task at a time, with what it must fulfil."

- **When a session starts, F1 adds to its instructions** which agents it may give work to and ask, with their names, roles and this text. Whoever is given work is also told who gave it, and can ask back.
- **An agent only learns about those that it is connected to.** One in the graph with no line to it cannot be reached.
- **They can be asked for again,** with a tool, since the team can change while an agent works.

| Tool of F1 | Does |
| --- | --- |
| `list_colleagues` | Those that it may reach, what they can do and whether they are free |
| `give_task` | Makes a task for another. F1 checks the line, the limits and the permission level, and queues it if nobody is free |
| `ask` | Asks another a question without making a task |
| `report` | Says that its own task is done, with the result, or that it is stuck |
| `ask_person` | Makes a question for a person |

## Proposal: the board

A column has a name and, if work is done in it, the role that does it. The first team has:

| Column | Who | Then |
| --- | --- | --- |
| Pending | Nobody | The project manager or a person says that it is ready |
| Ready | Nobody | Goes on when a developer is free |
| In progress | Developer | Reports a result |
| Testing | Tester | Goes on, or goes back with what is wrong |
| For approval | The owner | Goes on, or goes back with a comment |
| Done | Nobody | |

**Waiting for a person is a mark on the card and not a column,** since it can happen anywhere. A person can move a card, stop a task and write to its agent at any time. A task that has gone back three times stops and asks a person, so that two agents do not go on for ever.

## Proposal: where agents work

**A container** here is a Docker container, like the one that F1 runs in on the home server today. It is not a package from npm. It is a closed box with its own files, so a command that goes wrong cannot reach F1, its data or the rest of the server.

- **It is a container of its own beside that of F1,** with the harnesses, Git and what the projects need, such as Bun. The plugins of the harnesses run in it, and connect to F1 as clients. F1 needs no access to Docker, as [today](docker.md#a-new-version).
- **It is not a full protection.** It reaches the network, and what is in the project is sent to the model.

**Git** is what fetches a project. Each project has the address of a repo, usually on GitHub:

1. The first time, the repo is cloned to a folder in the container. That is a complete local copy with its history.
2. A task gets a branch and, if the project says so, a worktree: a folder of its own with that branch, made from the same local copy.
3. When the task is approved, its branch is sent to GitHub, or merged in the local copy. **Agents never send anything to `main` on GitHub.**
4. For GitHub, the container has a key that only works for the projects that it is given.

**A project can also have no repo elsewhere,** such as the texts of a business. It is then a folder with a local Git repo, so that changes can be seen and undone.

**Tasks that share a folder** see each other's changes at once. Only one task at a time can change files there, while others can read.

## Proposal: models to fall back on

- **A definition has a list of models in order,** each with the harness that runs it. The first that can be used is chosen when a task starts.
- **If a model stops answering,** the harness tries again, and then goes on with the next one on the list if it can. Otherwise the task starts a new session, with a summary of the old one.
- **Work is only sent to a cloud model that is on the list.** A definition with only local models waits until the computer is on.
- **The card and the log say which model was used,** and changing to another gives a notification.

## Proposal: permission

| Level | Asks before |
| --- | --- |
| Careful | Each command, and each change of a file |
| Usual | Each command, and changes outside its folder |
| Free | Nothing but what reaches other people |

An agent never gives another a freer level than its own. A question is an object, so it is seen on the card and as a notification, and can be answered from any page. Whether "each command" is too often is what the prototype is to show. A list of commands that are always allowed, such as running the tests, is the likely next step.

## Proposal: speech

The owner has good experience with these, and they are used first:

| | Model | Runs on | Danish |
| --- | --- | --- | --- |
| Speech to text | NVIDIA Parakeet-TDT 0.6B v2, int8, through sherpa-onnx | Processor | No, only English. Version 3 has 25 languages, with Danish |
| Text to speech | OmniVoice | Graphics card | Yes, according to its own list |
| Text to speech, when the graphics card has no room | Kyutai Pocket TTS, 100M | Processor | No |

- **Each is a plugin, with a shared type for each direction,** so that another model can take its place.
- **The plugin for text to speech chooses by how much memory of the graphics card is free,** since local models need it too.
- **The page** records while a button is held. A browser only gives the microphone to a page with HTTPS, which the home server has.
- **Sound** needs [streams](../architecture.md), which are designed and not built, or is sent in pieces over HTTP.

## Where the framework may lack something

- **A conversation** grows while it is written, and an output is a whole value. Sending only what is new may need streams.
- **The log** is a new type of saved data, with many entries that are read by agent, task and time. Whether the history of F1 can hold it must be looked into.
- **The plugin of a harness runs in another container** than F1, while its UI and its description come from F1. Plugins that run elsewhere are allowed by the protocol, but nothing does it yet.
- **The graph editor** should look and work like that of flows. That one belongs to a plugin, so what both need would move to the SDK.

## In which order

Each step is agreed with the owner before it begins.

1. A prototype of what is seen, with made-up agents: the graph, the board and one agent
2. A prototype of the simple harness with one agent in a folder made for it, to learn what it is like to be asked
3. The design is corrected, and the type of a harness is agreed
4. The simple harness and Pi, with one agent
5. The team for software, with the board
6. The graph editor, and then the business team
7. Speech
8. Claude Code and Copilot
