# Agents 1

The words that only Agents 1 has: the app in which AI agents work together. Everything else is in the [glossary of the framework](../../GLOSSARY.md), and a word is never in both. The [design](../../docs/design/orchestrator.md) says how they belong together.

**Agents 1**:
The app itself. In code it is `orchestrator`, and where there is little room "A1".
_Avoid_: Framework1 or F1, which are what it is built on

**Harness type**:
A program that can run agents, such as Pi. Each has a plugin.
_Avoid_: Runner, engine, provider

**Harness instance**:
A harness that runs, with one agent instance in it.
_Avoid_: Instance alone, when it is not clear what it is an instance of

**Agent definition**:
What an agent is to be: its role, instructions, models and permission mode. It can be used in many teams.
_Avoid_: Template, profile, persona

**Agent instance**:
A lasting member with a name, such as Developer 1. "Agent" alone means this one.
_Avoid_: Bot, worker, assistant

**Member**:
What the orchestrator saves of an agent, so that it is the same one after a restart or with another harness. On the page it is simply the agent.
_Avoid_: User, participant

**Team definition**:
The graph of a team: its agents, each with its agent definition, who may give work to whom, and the columns of its board. A team keeps the graph that it was made with until somebody updates it.

**Team instance**:
A team that works on a project. "Team" alone means this one.
_Avoid_: Crew, swarm

**Project**:
What a team works on: a folder with a Git repo.
_Avoid_: Workspace, repo

**User request**:
What a person asks a team for, in their own words. It is refined into tasks.
_Avoid_: Task, ticket, prompt

**Task**:
A piece of work that an agent can do, with a description, a column and a result.
_Avoid_: Ticket, issue

**Job**:
What an agent can have to do, when it does not matter which of the two it is: a task or a user request. On the page it is always called what it is.
_Avoid_: Assignment, work item

**Session**:
One conversation of an agent, about one task.
_Avoid_: Thread, chat

**Entry**:
Something that has happened in a session: a message, a request to a model, the use of a tool, or a question.
_Avoid_: Event, which is a port type, and step

**Question**:
What an agent waits for a person to answer: a permission, or a choice.
_Avoid_: Approval, which lets in a client

**Permission mode**:
What an agent does without asking: Plan, Manual or Accept edits.
