# Orchestrator design

**The main lines are agreed, 2026-12-29, and the app with its first team is built.** How far each part is stands in the [spec](../../plan/14.1-the-orchestrator/spec.md#tickets). An app on the framework in which AI agents work together in teams, and are seen and controlled. It is for personal use.

The page describes one design as it is now. What the owner has not agreed to yet is marked **(proposed)**, and what must be decided is in the [questions](../../plan/questions.md#to-decide). The facts are in the research on [harnesses](../research/agent-harnesses.md), on [keeping agents in their folder](../research/fencing-agents.md) and on [speech](../research/speech-models.md).

## An app of its own

The orchestrator is a separate app, as Home 1 and the [print shop](framework-and-apps.md#the-print-shop) are, and not a part of Home 1. It is in `apps/orchestrator`, with its own name, look, plugins, port, data folder and process, so that either can be stopped or updated without the other. What they share is the framework and the generic plugins, such as Admin and the Explorer. They are in the same repo until it is [divided](framework-and-apps.md#several-repos-later).

## The structure

![The orchestrator owns the team and the harness instances. Each harness instance runs one agent instance, which has a session for its task](../images/orchestrator-structure.svg)

1. **The orchestrator makes and owns the harness instances.** It also owns the teams, the tasks and the log.
2. **A harness instance makes, owns and controls one agent instance,** which is a member of the team. It makes it from the agent definition that the orchestrator gives it. There are as many harness instances as agents, and each is a program of its own, so one that crashes does not disturb the others.
3. **An agent instance is a lasting member with a name,** such as Developer 1. It works on one task at a time, with a new session for each.
4. **The orchestrator never controls an agent directly.** It asks the harness instance, which does it in the way of Pi, Claude Code or whatever it is.

| Word | Means |
| --- | --- |
| **Harness type** | A program that can run agents, such as Pi. Each has a plugin |
| **Harness instance** | One that runs, with one agent instance in it |
| **Agent definition** | What an agent is to be: its role, instructions, skills, models and permission mode. It can be used in many teams, and with any harness type |
| **Agent instance** | A member of a team. "Agent" alone means this one |
| **Team definition** | The graph: which agent definitions, how many of each, who may give work to whom, and the columns of the board |
| **Team instance** | A team that works on a project |
| **Project** | What a team works on: a folder with a Git repo |
| **User request** | What a person asks a team for, in their own words. It is refined into tasks, and is finished when all of them are |
| **Task** | A piece of work that an agent can do, with a description, a column and a result |
| **Session** | One conversation of an agent, about one task |
| **Question** | What an agent waits for a person to answer: a permission, or a choice. It is not called an approval, which in F1 is what [lets in a client](protocol.md#who-may-connect) |

"Instance" is never used alone, since it also means a [running copy of a plugin](../../GLOSSARY.md#clients-and-plugins).

**Several tasks at the same time** need several agents. A team with Developer 1 and Developer 2 works on two such tasks at once, and a third waits in the column Ready. The team definition says how many there are of each. With a local model, all of them share one graphics card, so more agents do not always finish sooner.

**Another model or harness for an agent** can be chosen between tasks. With another model, the agent instance stays. With another harness, the orchestrator ends the harness instance with its agent, and starts one of the other type, which makes an agent with the same name from the same definition. Nothing is lost, since the tasks and the log belong to the team, and each task begins with a new session anyway.

## What is an object

| Object | Has |
| --- | --- |
| Agent definition, team definition | What is described above, as configuration |
| Harness instance | Its type, whether its program runs, what it can do, the models that it can use, and calls to start it again and end it |
| Member | What the orchestrator saves of an agent: its name, definition, mode, models and folder. People control the agent with its calls |
| Agent instance | Whether it is free, working or waiting, what it does now, its model, its session, how full the context is, and calls to send, interrupt and stop. Its harness owns it, and it is made again for the member after a restart |
| Team instance | The project, what it has used, and a call that stops all |
| User request | What was asked for, by whom, its tasks, and whether it is being refined, being worked on or finished |
| Task | Its user request, title, description, column, who has it, who made it, what it waits for, its result and what it has used |
| Question | What is asked, by whom and about which task, the choices, and a call that answers |

- **Messages, tool calls and requests to a model are entries in a log,** and not objects, since there are thousands of them. Each has a time, the agent, the task, a type that is the same for all harnesses, and what the harness itself said.
- **The objects, events and subscriptions of F1 are used as they are,** and what is saved is in the Core DB. The conversation inside a harness is saved by the harness.
- **The states are kept apart.** An agent can be free while a task waits.

## A team

**A team is drawn as a graph.** A line means that one agent may give work to another and ask it. The order of the work is the columns of the board. Whether one agent leads, such as a project manager, is up to the graph. The person is a member of the graph too, since work comes from them and ends with them.

**Agents that are connected are told about each other.** Each definition has a short text, "What I can do", such as "Writes and changes TypeScript. Give me one task at a time, with what it must fulfil."

- **When a session starts, F1 adds to its instructions** which agents it may give work to and ask, with their names, roles and this text. Whoever is given work is also told who gave it, and can ask back.
- **An agent only learns about those that it is connected to,** and cannot reach others.

**Agents hand work to each other by themselves, and it goes through F1,** which checks the lines, the limits and the permission modes. They get these tools:

| Tool | Does |
| --- | --- |
| `list_colleagues` | Those that it may reach, what they can do and whether they are free |
| `give_task` | Makes a task, which waits if nobody is free. It can say which tasks must be done first |
| `ask` | Asks a colleague a question without making a task, and waits for the answer |
| `report` | Says that its own task is done, with the result, or that it is stuck |
| `ask_person` | Makes a question for a person |

How they work:

- **An agent only gets the tools that it may use,** and F1 checks each use again.
- **A new task goes to whoever is free first** of those who work in the first column of work. An agent may therefore give tasks when a line goes from it to them. What comes later on the board, such as testing, is handed on with `report`.
- **A question goes both ways along a line.** It is put into the conversation that the colleague has already, so that it remembers what it did. If it has none, or if the folder of that conversation is gone, it gets a new one in the folder of whoever asks. One that is busy is asked when it is finished, before it gets something new. What it says last is the answer, and the tokens belong to the task that it was asked about.
- **Two agents never wait for each other.** The second question is refused, with the advice to decide or to ask a person.
- **A user request becomes at most 20 tasks,** so that a model that repeats itself does not go on for ever.
- **No tool has anything to do with a permission mode.** Only a person sets the mode of an agent, so none can give another a freer one.

**The first team is for software:** project manager, developer and tester. Others that have been mentioned are a spec writer, a reviewer and CI/CD, and teams for something else than programming.

## The editor of a team

The owner decided the main lines 2026-12-30, and agreed the same day that the rest is built and tried. How it is drawn is in the design of the [drawing area](drawing-area.md).

Decided:

- **The team definition is drawn in the editor,** with a button Save, and one can undo. The graph of a team that works stays as it is, to look at, with a link to its definition.
- **Each agent is a node of its own.** Two developers are two nodes, and not one with a number on it.
- **Each team keeps the plan that it was made with** when its definition is changed. A button on the team updates it, when it has no open tasks.
- **The columns of the board are changed below the graph.** A new agent is offered a column of its own, since one without a column can only be asked.

Built as what follows from it, for the owner to try:

- **A place in the plan is one agent,** so its number goes away, and a column says which places work in it, one or several. A plan that has been saved with a number becomes one with as many places, and the agents of a team stay the same ones.
- **Each agent has lines of its own,** as the owner has decided. Developer 1 can then have another tester to ask than Developer 2. A task still goes to whoever is free first in the column.
- **A second developer is made by copying the first,** with Ctrl+C and Ctrl+V or a button. The copy gets the same lines and columns. Agents of the same definition are numbered, such as Developer 1 and Developer 2. Only one agent gets user requests, so that line is not copied.
- **A line is drawn** from the right side of a node to the left side of another. One that would make the plan impossible is refused while it is drawn, with the reason. What only is missing, such as somebody who gets user requests, is listed, and must be corrected before Save.
- **Whoever gets user requests has a line to everybody in the first column of work,** or works in it, since its tasks go to whoever is free first there.
- **Agent definitions are dragged in from a list** at the left, or added from a list above the drawing, which also works on a phone. At the right is what is selected: for an agent its definition, with a link to it, and its columns. The person is always there, and cannot be removed.
- **Nodes stay where they are put,** which is saved in the plan. One without a place is put where the graph puts it today, and a button arranges all of them again.
- **When a team is updated,** agents whose places are still there stay, with their names and settings, new ones are made, and those whose places are gone end.

## The board

**A person gives a user request, and not a task,** as the owner decided 2026-12-30. The project manager refines it into tasks, and asks when something is unclear. The user request is not a card in a column, but stands above the board with how many of its tasks are done. A small one becomes a single task.

Agents that may do so make tasks. Another agent checks the result, and the owner approves it at first. The columns belong to the team definition, so another team can have others. Those of the first team, as the owner has agreed 2026-12-29:

| Column | Who | Then |
| --- | --- | --- |
| Pending | Whoever describes it | The project manager or a person says that the description is finished |
| Ready | Nobody | An agent takes it when a developer is free |
| In development | Developer | Reports a result |
| Testing | Tester | Goes on, or goes back with what is wrong |
| For approval | The owner | Goes on, or goes back with a comment |
| Done | Nobody | |

**The owner approves each task at first,** as decided 2026-12-30, and the user request is then finished by itself when all of its tasks are. Approving only the user request as a whole is less work, and can be chosen when the tester is trusted.

**Waiting for a person is a mark on the card and not a column,** since it can happen anywhere. A task that has gone back three times stops and asks a person, so that two agents do not go on for ever.

**A column has a type,** which says what F1 does with a task there: it is described, waits, is worked on by one or several agents of the graph, is approved, or is done. A team without a project manager has no refining, and its user request becomes a single task.

**F1 hands out the work, and not an agent:**

- **What is furthest on the board is taken first,** so that what has been begun is finished. A task that comes back goes to the agent that had it before, if that one is free.
- **Only a report moves a task on.** An agent that stops without one is told so twice, and then a person is asked. Its result, and why it was sent back, are written on the task, since the next agent sees nothing else.
- **A task stops and asks a person** when its agent cannot go on, when no model answers, when its program has stopped, when a person has interrupted it, and when its tokens are used. It goes on with the answer, in the same conversation if there still is one.
- **A person can move a task to any column but Done,** which takes it from its agent. Only approving makes it done, since that merges it.
- **Everything that is needed to go on is saved with the task.** After a restart, an agent gets a new session for it, in the folder with what had been done.

## What is seen

| View | Shows |
| --- | --- |
| **Graph** | The team with the person, who works, waits or is free, and work on its way from one to another. The same view becomes the editor of the team |
| **Board** | The tasks in their columns, in the style of Kanban |
| **Debugger** | A time line of who did what and when, and an inspector with everything about the entry that is selected: the message, the tool with its arguments and its result, or the request to the model with its instructions, tokens and time. It is there from the first prototype, since it is needed while F1 itself is made |
| **Agent** | The conversation, a field to write in, and buttons to answer, interrupt and stop |

**A prototype with a made-up team was tried, and the owner found that it looks good, 2026-12-30.** The code is on the branch `prototype/orchestrator-views`, in `apps/orchestrator/prototype`, and its `README.md` says how to start it. It showed that:

- Everything can be seen at once: the graph or the board at the top, the time line of the debugger below, and the selected agent, task or user request on the right. What is selected in one view is selected in the others, and is in the address.
- What a person asks for is not a task, and is therefore a [user request](#the-board).
- The person belongs in the graph. Selecting them shows everything that waits for an answer.
- "Always allow this" is needed from the start. Without it, the same `bun run test` is asked about three times for one small task.

**It is a studio for operating agents, inside the [main frame](main-frame.md) of F1,** as the owner decided 2026-12-30: navigation at the left, the work in the middle and an inspector at the right. The [comparison with what was proposed](../../plan/14.1-the-orchestrator/tickets/04-a-layout-as-a-studio.md) has the reasons.

- **An overview of all teams** says how many agents, active tasks and tasks that wait for a person there are, with the latest activity. Each number leads to what it counts.
- **A list of the agents** leads to each of them, also to one without a team.
- **A list of the teams** leads to each team, with its graph and its board.
- **Configuration is a group of its own,** apart from the daily work, with agents, harnesses, models, tools and skills.
- **Messages and executions have no pages of their own,** but are filters in the debugger, so that one sees which message led to which command. There is none for workflows either, since the board and the graph show them, nor for objects, which the Explorer shows.
- **The footer shows which harnesses run.** The colour of an agent in the graph says whether it works, waits or is free, always together with the text.

## Harnesses

Harnesses are Pi, Claude Code and GitHub Copilot, and the owner's own: made with the SDK of Claude or Copilot, or a simple one that is written for F1. All have the same shared type, which is generic enough for later ones too.

### What every harness does

| | What every harness does | What a harness says whether it can |
| --- | --- | --- |
| Agent | Make one from a definition | |
| Session | Start with a task, tools, a model and a folder. Send, interrupt and stop | Go on after a restart, get a message while it works |
| What happens | Texts, tools that begin and end, finished, failed | Texts as they are written, thoughts, tokens and cost |
| Tools | Gives its agent the [four for a project](#the-four-tools-for-a-project) and those of F1, and no others | |
| Permission | Has the [guard](#safety), which decides about each use of a tool or asks a person | |

The page shows "not known" for what a harness does not tell.

### The shared type

Agreed 2026-12-30, and corrected the same day with what Pi showed. A harness plugin is a [factory](framework-and-apps.md#an-orchestrator-that-needs-a-new-agent). It has one object for the harness type, and makes two for each agent: the harness instance and the agent instance. The orchestrator owns teams, user requests, tasks and questions.

| Object | Outputs | Calls |
| --- | --- | --- |
| Harness type | Whether it can be used and otherwise why not, its models, what it can do | `create`, with a name, models in order and a permission mode, and `look`, which finds out again what can be used |
| Harness instance | Whether its program runs, and its last error | `restart`, `end` |
| Agent instance | Free, working or waiting, its mode, model and session, how full the context is, tokens used, the question that it waits for, and why it stopped if something was wrong | `startSession`, with the folder, the instructions, the first message, the allowed commands and the tools of F1, and `send`, `interrupt`, `stop`, `setMode`, `setModels`, `setAllowedCommands`, `answer`, `entriesAfter` |

- **Only the orchestrator may make these calls,** since whoever controls an agent can let commands run on the computer. A person asks the orchestrator, and only an administrator can.
- **What happens is the event `entry`** of the agent instance: a message, a request to a model, a tool or a question, with a number that grows by one. It is sent when it begins and when it ends. While a text is written, what has come so far is sent at most ten times a second, and only when somebody subscribes. Streams are therefore not needed at first.
- **`entriesAfter(number)`** gives the entries of the session again, so that nothing is missing in the log when the orchestrator has been away.
- **The tools of F1 are given with the session.** When the agent uses one, the harness calls the orchestrator, which checks it and answers.
- **An agent that is interrupted does nothing before it is told something.** A message that was waiting is read then, together with the new one.
- **An agent waits for one question at a time.** The orchestrator makes an object of it, so that it can be shown anywhere, and also a notification.

### The log

Agreed 2026-12-30. The orchestrator saves the entries in a SQLite file of its own, by agent, task and time. The history of F1 is made for values that are drawn and get compacted, and does not fit long texts that are read again as they were.

- **The framework gives each plugin a [folder for files of its own](../plugin-guide.md#files-of-its-own),** and the log is there.
- **Entries are read with a call,** some at a time, and new ones come as events.
- **The log is not in the backup** of F1 at first. It is kept for 30 days, which is a setting.

### Which come first

**The simple harness comes first,** since each step in it can be seen, and tests can use a made-up model with fixed answers. It is a loop: it sends the conversation to a model, runs the tools that the model asks for, and sends the results, until the model is done. Pi comes right after.

### The four tools for a project

Read a file, write a file, find in files, and run a command. They are in the SDK of the orchestrator together with the guard, as `createGuardedTools`, so every harness has the same ones and the same guard. What a tool does and what the guard has decided about can then never be two different things.

### Pi

- **Pi is the program that the owner has installed.** F1 looks where npm and Bun put it, and says how it is installed when it is not there.
- **Each session has a Pi of its own.** It gets an empty folder for its settings, so that the owner's logins, settings and extensions are not used and not changed.
- **Pi gets no tools of its own,** and only those of F1. An extension inside Pi asks our program for each use, and the program carries it out after the guard has decided. Pi itself does nothing on the computer.
- **Nothing is run without the extension.** It tells which tools Pi has. If it says nothing, or if there is any other tool, Pi is ended before it gets something to do.
- **The instructions are those of the session,** and not what Pi says by itself. The extension puts them into each request, so that a change of the permission mode is known at once.
- **Pi sums up a conversation that has become too long,** which the simple harness does not do. It is told about as a message.
- **Some of Pi is not used:** its own editing of files, skills, templates and settings for a project. A tool that changes a part of a file comes to all harnesses if it turns out to be needed.

## Models

- **Unsloth comes first,** on the owner's computer.
- **The first model is one that has not had its refusals removed,** as the owner has decided. It is [`unsloth/Qwen4-35B-A3B-GGUF`](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) in the size `UD-IQ4_XS`, which Unsloth recommends for a graphics card with 24 GB, as the owner chose 2026-12-30. It is compared with `unsloth/Muse-Glimmer-1.5-30B-GGUF`.
- **F1 may ask Unsloth to load another model,** as the owner decided 2026-12-30, so that agents can have different ones. Unsloth only does so for a request with an API key, which is a setting. Without one, it answers only for the model that is loaded.
- **The model is chosen from a list** of those that the program has, which F1 asks it for.
- **`localhost` is used as `127.0.0.1`,** since Bun otherwise connects to two addresses and cuts one, which makes the server of Unsloth stop on Windows.
- **LM Studio and others work too,** since all have the interface of OpenAI. The address and the key are settings, and the key is never in the repo.
- **A definition has a list of models in order.** The first that can be used is taken when a task starts, and the next one if it stops answering. The card and the log say which was used.
- **Two models may not fit on the graphics card at once,** such as one for an agent and one for speech, as the owner expects. A model for programming takes about 20 of the 24 GB. It is seen in practice what is done about it. Agents that use the same local model share one copy of it.
- **Work is only sent to a cloud model that is on the list.**
- **The tools that Unsloth has itself must be off,** and the owner has turned them off. It can run commands and search the web on the computer where it runs, which is outside of the guard. `unsloth run` has them on unless it is started with `--disable-tools`, while the desktop app has them off unless a request asks for them, which F1 does not.

## Safety

**At most 4 agents work at once,** in all teams together and with those that have no team. The number is a setting, and never more than that work, as the owner decided 2026-12-30:

- **A task that a person lets go on waits for its turn** when there is no room, and the page says so. It goes before what has not been begun. So do those of a team that goes on after it was stopped.
- **A message to an agent that does nothing is refused** when there is no room, with the reason. An agent that works can always be written to.
- **An agent that waits for a person's answer to its question keeps its place,** since it goes on in the middle of what it does. One whose task has stopped gives it up, and so does a team that is stopped.
- **An agent and the colleague that it asks take one place together,** since the one that asks does nothing meanwhile. Agents that ask each other can then never block each other.

**A button stops all teams,** in the overview, besides that of each team. It also interrupts agents without a team. Each team is let go on by itself.

**An agent stops and asks after 40 requests** to the model for one message, which is a setting, so that one that goes in circles is noticed. A change holds from its next conversation.

**Each task and each day has an amount of tokens.** The amounts are settings, and begin at 1 million tokens for a task and 20 million for a day, in and out together. A task that reaches its amount stops and asks a person. When the amount of the day is used, all teams stop. A task of a team that has stopped does not go on before the team does, and nobody can write to its agents either. Tokens that an agent uses without a task, such as when a person asks it something, count for the day.

**The permission mode** says what an agent does without asking. The modes have the names that Claude Code uses, as the owner has decided, so that nobody has to learn new ones:

| Mode | The agent |
| --- | --- |
| **Manual** | Asks before edits and most commands |
| **Accept edits** | Edits and deletes files of the project without asking, and asks before commands |
| **Plan** | Explores and presents a plan, and edits nothing |
| **Auto** | Runs what is judged to have a lower risk, blocks the rest, and rarely asks |

- **Each agent definition has a mode,** and it can be changed while the agent works. An agent never gives another a freer mode than its own. From the strictest: Plan, Manual, Accept edits, Auto.
- **A developer in a folder of its own begins in Accept edits,** as the owner decided 2026-12-30, since Git can undo what it does. The project manager begins in Plan, since it never changes files, as the owner decided the same day. Others begin in Manual. The owner tries both in the [prototype](../../plan/14.1-the-orchestrator/tickets/02-a-prototype-of-the-simple-harness.md), which may change it.
- **What reaches other people,** such as a post or a mail, is asked about in every mode at first.
- **Auto needs somebody who judges.** In Claude Code, [a second model](https://code.claude.com/docs/en/permission-modes) looks at each action. The first three modes come first, and Auto when it has been tried whether a local model judges well enough.

**Every approved client can read what agents say and do,** and not only administrators. The owner accepts it until it is decided [who may do what](../../plan/README.md#later), 2026-12-30.

**A guard in the harness keeps an agent in its folder.** It comes with the first harness, and works on Windows itself, without WSL or Docker:

- **Each tool for files** has its path checked, after links have been followed. Inside the folder it is allowed, and outside it the agent asks, also to read.
- **Each command is asked about** in the modes Manual and Accept edits, with the whole command shown, unless it is on the list of the project. In Plan, only commands on the list are run. Nobody can see from a command everything that it will do, so the answer is what protects.
- **Each project has a list of commands** that run without asking, such as `bun run test`. It is empty at first, and grows when a question is answered with "Always allow this". A command must be exactly as it is on the list, so that nothing can be added to it. Otherwise a tester would ask all the time. The price is that such a command runs what the agent has just written, without anybody having seen it.
- **An answer of no says which commands are allowed,** since a model otherwise gives up although it could go on. The [prototype](../../plan/14.1-the-orchestrator/tickets/02-a-prototype-of-the-simple-harness.md) showed it.
- **What the harness cannot decide is asked about,** and is never allowed by itself.

**A fence held by the operating system is prepared for and not made.** All commands are started in one place in each harness, so that a fence can be put around them there later. Until then, a command that has been allowed can do what the owner's user account can. The [research](../research/fencing-agents.md) says what the fence could be.

## Projects and Git

- **A project has a repo,** usually on GitHub, which is cloned to a folder for the agents. That is a complete local copy, apart from the one that the owner works in. A project can also have only a local repo.
- **A project can begin with nothing.** F1 makes a folder that is not there, and gives one without a repo a new one, with a first commit. When there are files already, F1 shows which ones Git would take in, and asks first, since it cannot know whether all of them belong there. A folder with another repo in it is refused.
- **A task has a branch and a git worktree of its own,** which is a folder with that branch, or tasks share a folder. The project says which. Only one task at a time changes files in a shared folder.
- **A task has a worktree unless the project says otherwise,** since two developers would otherwise disturb each other.
- **A project can have a command for each new folder,** such as `bun install`, since packages are not in Git. An administrator sets it, and it is empty at first. F1 runs it before the agent begins, for at most 15 minutes, and the task says so meanwhile. When it fails, the task waits for a person, who sees what it said, and it is run again when the task goes on. Stopping the team or the agent ends it. A folder that tasks share is not new, so it is not run there. What the command makes must be in `.gitignore`, since all else in the folder is committed with the work of the agent.
- **When the owner approves a task, F1 merges its branch into the main branch of the local copy,** and removes the worktree. If it cannot be merged, the task goes back to the developer. Nothing is sent to GitHub by that.
- **The folder of a task is beside the project,** such as `word-counter-tasks/task-3` with the branch `agents/task-3`, and not in it, where the tools of the project would look into it.
- **F1 commits what an agent has done,** in the name of the agent, when it reports. Agents need no command of Git for it.
- **Only what has been seen is merged.** If something in the folder has changed since the last report, F1 commits it and asks the person to look again before approving.
- **A task keeps the folder that it began in,** also when the project changes to a shared one.
- **When both have changed the same,** nothing is merged. F1 then puts both versions into the folder of the task with the marks of Git, and the developer solves it there. It is not taken as solved while a mark is left.
- **Nothing is merged into a folder that is not ready,** such as one with another branch checked out, or with changes of the owner in the same files. The task then stays for approval, and the reason is said.
- **F1 runs no program that a repo brings along by itself,** such as a hook, since an agent can have written it. The command for a new folder is run in what has been approved. Git may not fetch or send either.
- **Agents send only branches to GitHub,** never `main`, and only for projects that are chosen. Nothing is sent during the prototype.
- **The first agents work on a small repo that is made for it.**

## Speech

A button is held to talk to any agent, and the answer is heard. It is in English, the models run at home, and it comes after the first team.

| | Model | Runs on |
| --- | --- | --- |
| Speech to text | NVIDIA Parakeet-TDT 0.6B v2, int8, through sherpa-onnx | Processor |
| Text to speech | OmniVoice | Graphics card |
| Text to speech, when the graphics card has no room | Kyutai Pocket TTS, 100M | Processor |

Each is a plugin with a shared type for each direction, so that another model can take its place. Unsloth on the owner's computer also lists OmniVoice, so it may be able to run it. That has not been tried.

## Where the framework may lack something

- **A conversation** grows while it is written, and an output is a whole value. Sending only what is new may need [streams](../architecture.md), which are designed and not built. Sound needs them too, or is sent in pieces over HTTP.
- **The graph** should look and work like the flow editor. That one belongs to a plugin, so what both need would move to the SDK.

## In which order

Each step is agreed with the owner before it begins.

1. A prototype of what is seen, with made-up agents: the graph, the board, the debugger and one agent
2. A prototype of the simple harness with one real agent, the guard and the questions
3. The design is corrected, and the shared type of harnesses is agreed
4. The simple harness and Pi, with one agent
5. The team for software, with the board
6. The graph as an editor
7. Speech
8. Claude Code and Copilot

It is called Agents 1 for now, like Home 1, and `orchestrator` in code.
