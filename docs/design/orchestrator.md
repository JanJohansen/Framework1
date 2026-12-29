# Orchestrator design

**Being discussed. Nothing is implemented, and nothing is until the owner says so.** An app on the framework in which AI agents work together in teams, and are seen and controlled. It is for personal use.

The page describes one design as it is now. What the owner has not agreed to yet is marked **(proposed)**, and what must be decided is in the [questions](../../plan/questions.md#to-decide). The facts are in the research on [harnesses](../research/agent-harnesses.md), on [fencing agents in](../research/fencing-agents.md) and on [speech](../research/speech-models.md).

## The structure

![The orchestrator owns the team and the harness instances. Each harness instance owns its agent instances, and each agent instance its session](../images/orchestrator-structure.svg)

1. **The orchestrator makes and owns the harness instances.** It also owns the teams, the tasks and the log.
2. **A harness instance makes, owns and controls its agent instances,** which are the members of the team. It makes each from an agent definition that the orchestrator gives it.
3. **An agent instance is a lasting member with a name,** such as Developer 1. It has a new session for each task.
4. **The orchestrator never controls an agent directly.** It asks the harness instance, which does it in the way of Pi, Claude Code or whatever it is.

| Word | Means |
| --- | --- |
| **Harness type** | A program that can run agents, such as Pi. Each has a plugin |
| **Harness instance** | One that runs. It can have several agent instances **(proposed)** |
| **Agent definition** | What an agent is to be: its role, instructions, skills, models and permission level. It can be used in many teams, and with any harness type |
| **Agent instance** | A member of a team. "Agent" alone means this one |
| **Team definition** | The graph: which agent definitions, how many of each, who may give work to whom, the columns of the board and the limits |
| **Team instance** | A team that works on a project |
| **Project** | What a team works on: a folder with a Git repo |
| **Task** | A piece of work, with a description, a column and a result |
| **Session** | One conversation of an agent, about one task |
| **Question** | What an agent waits for a person to answer: a permission, or a choice. It is not called an approval, which in F1 is what [lets in a client](protocol.md#who-may-connect) |

"Instance" is never used alone, since it also means a [running copy of a plugin](../../GLOSSARY.md#clients-and-plugins).

**Another model or harness for an agent** can be chosen between tasks. With another model, the agent instance stays. With another harness **(proposed)**, the orchestrator ends the agent instance and asks the other harness instance to make a new one with the same name, from the same definition. Nothing is lost, since the tasks and the log belong to the team, and each task begins with a new session anyway.

## What is an object

| Object | Has |
| --- | --- |
| Agent definition, team definition | What is described above, as configuration |
| Harness instance | Its models, what it can do, whether it works, and calls that make and remove agent instances |
| Agent instance | Whether it is free, working or waiting, what it does now, its model, its session, how full the context is, and calls to send, interrupt and stop |
| Team instance | The project, what it has used, and a call that stops all |
| Task | Title, description, column, who has it, who made it, what it waits for, its result and what it has used |
| Question | What is asked, by whom and about which task, the choices, and a call that answers |

- **Messages, tool calls and requests to a model are entries in a log,** and not objects, since there are thousands of them. Each has a time, the agent, the task, a type that is the same for all harnesses, and what the harness itself said.
- **The objects, events and subscriptions of F1 are used as they are,** and what is saved is in the Core DB. The conversation inside a harness is saved by the harness.
- **The states are kept apart.** An agent can be free while a task waits.

## A team

**A team is drawn as a graph.** A line means that one agent may give work to another and ask it. The order of the work is the columns of the board. Whether one agent leads, such as a project manager, is up to the graph.

**Agents that are connected are told about each other.** Each definition has a short text, "What I can do", such as "Writes and changes TypeScript. Give me one task at a time, with what it must fulfil."

- **When a session starts, F1 adds to its instructions** which agents it may give work to and ask, with their names, roles and this text. Whoever is given work is also told who gave it, and can ask back.
- **An agent only learns about those that it is connected to,** and cannot reach others.

**Agents hand work to each other by themselves, and it goes through F1,** which checks the lines, the limits and the permission levels. They get these tools **(proposed)**:

| Tool | Does |
| --- | --- |
| `list_colleagues` | Those that it may reach, what they can do and whether they are free |
| `give_task` | Makes a task for another, which waits if nobody is free |
| `ask` | Asks another a question without making a task |
| `report` | Says that its own task is done, with the result, or that it is stuck |
| `ask_person` | Makes a question for a person |

**The first team is for software:** project manager, developer and tester. Others that have been mentioned are a spec writer, a reviewer and CI/CD, and teams for something else than programming.

## The board

The owner, and agents that may do so, make tasks. Another agent checks the result, and the owner approves it at first. The columns of the first team **(proposed)**:

| Column | Who | Then |
| --- | --- | --- |
| Pending | Nobody | The project manager or a person says that it is ready |
| Ready | Nobody | Goes on when a developer is free |
| In progress | Developer | Reports a result |
| Testing | Tester | Goes on, or goes back with what is wrong |
| For approval | The owner | Goes on, or goes back with a comment |
| Done | Nobody | |

**Waiting for a person is a mark on the card and not a column,** since it can happen anywhere. A task that has gone back three times stops and asks a person, so that two agents do not go on for ever.

## What is seen

| View | Shows |
| --- | --- |
| **Graph** | The team, who works, and who gives work to whom. The same view is the editor of the team |
| **Board** | The tasks in their columns, in the style of Kanban |
| **Debugger** | A time line of who did what and when, and an inspector with everything about the entry that is selected: the message, the tool with its arguments and its result, or the request to the model with its instructions, tokens and time. It is there from the first prototype, since it is needed while F1 itself is made |
| **Agent** | The conversation, a field to write in, and buttons to answer, interrupt and stop |

## Harnesses

Harnesses are Pi, Claude Code and GitHub Copilot, and the owner's own: made with the SDK of Claude or Copilot, or a simple one that is written for F1. All have the same shared type, which is generic enough for later ones too. It is agreed when the simple harness and Pi have both been looked at.

| | What every harness does | What a harness says whether it can |
| --- | --- | --- |
| Agent | Make one from a definition, and remove it | |
| Session | Start with a task, tools, a model and a folder. Send, interrupt and stop | Go on after a restart, get a message while it works |
| What happens | Texts, tools that begin and end, finished, failed | Texts as they are written, thoughts, tokens and cost |
| Tools | Gives its agents those of F1 | Tools of its own, such as those for files |
| Permission | Asks F1 before each tool that needs it | |

The page shows "not known" for what a harness does not tell.

**The simple harness comes first,** since each step in it can be seen, and tests can use a made-up model with fixed answers. It is a loop: it sends the conversation to a model, runs the tools that the model asks for, and sends the results, until the model is done. It has four tools besides those of F1: read a file, write a file, find in files, and run a command. Pi comes right after.

## Models

- **Unsloth comes first,** on the owner's computer. LM Studio and others work too, since all have the interface of OpenAI, and the address and the key are settings.
- **A definition has a list of models in order.** The first that can be used is taken when a task starts, and the next one if it stops answering. The card and the log say which was used.
- **Work is only sent to a cloud model that is on the list.**
- **The tools that Unsloth has itself must be off.** It can run commands and search the web on the computer where it runs, which is outside of every guard and fence here.

## Safety

**At most 4 agents work at once,** each task and each day has an amount of tokens, and a button stops all.

**Permission.** An agent asks at a level that its definition has, and never gives another a freer one:

| Level | Asks before |
| --- | --- |
| Careful | Each command, and each change of a file |
| Usual | Each command, and changes outside its folder |
| Free | Nothing but what reaches other people, such as a post or a mail |

Usual comes first, and is tried in a prototype before more is decided.

**Two things keep an agent in its folder (proposed).** No Docker is used at first. [What was looked at](../research/fencing-agents.md) shows that both are needed:

1. **A guard in the harness.** Each tool for files checks the path, after links have been followed, and refuses or asks when it is outside the folder. It is simple and can explain itself to the agent. It cannot stop a command, since a command is a program that does what it likes.
2. **A fence around each command,** which the operating system holds. The command can write only in the folder of the task and reach only the network addresses that are allowed. The library `@anthropic-ai/sandbox-runtime` makes it, without a container. Pi has an example that uses the same one.

**Agents 1 therefore runs in Ubuntu on the owner's computer,** in WSL, at first. The fence is well tried on Linux and new on Windows, and the home server is Linux too. How it is fenced in on the home server is decided when it moves there.

## Projects and Git

- **A project has a repo,** usually on GitHub, which is cloned to a folder for the agents. That is a complete local copy, apart from the one that the owner works in. A project can also have only a local repo.
- **A task has a branch and a git worktree of its own,** which is a folder with that branch, or tasks share a folder. The project says which. Only one task at a time changes files in a shared folder **(proposed)**.
- **Agents send only branches to GitHub,** never `main`, and only for projects that are chosen. Nothing is sent during the prototype.
- **The first agents work on a small repo that is made for it.**

## Speech

A button is held to talk to any agent, and the answer is heard. It is in English, the models run at home, and it comes after the first team.

| | Model | Runs on |
| --- | --- | --- |
| Speech to text | NVIDIA Parakeet-TDT 0.6B v2, int8, through sherpa-onnx | Processor |
| Text to speech | OmniVoice | Graphics card |
| Text to speech, when the graphics card has no room | Kyutai Pocket TTS, 100M | Processor |

Each is a plugin with a shared type for each direction, so that another model can take its place.

## Where the framework may lack something

- **A conversation** grows while it is written, and an output is a whole value. Sending only what is new may need [streams](../architecture.md), which are designed and not built. Sound needs them too, or is sent in pieces over HTTP.
- **The log** is a new type of saved data, with many entries that are read by agent, task and time. Whether the history of F1 can hold it must be looked into.
- **The graph** should look and work like the flow editor. That one belongs to a plugin, so what both need would move to the SDK.

## In which order

Each step is agreed with the owner before it begins.

1. A prototype of what is seen, with made-up agents: the graph, the board, the debugger and one agent
2. A prototype of the simple harness with one real agent, the guard and the fence
3. The design is corrected, and the shared type of harnesses is agreed
4. The simple harness and Pi, with one agent
5. The team for software, with the board
6. The graph as an editor
7. Speech
8. Claude Code and Copilot

It is called Agents 1 for now, like Home 1, and `orchestrator` in code.
