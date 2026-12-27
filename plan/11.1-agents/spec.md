# Spec: agents

An AI agent, such as Claude Code, connects to F1, looks around in it, and makes dashboards, flows and scripts. The owner approved the main lines 2026-12-27.

[Agents design](../../docs/design/agents.md) · [Why each agent is a client](../../docs/decisions/0018-each-agent-is-a-client.md)

## What it does

- An administrator adds an agent in Admin, and gets a line that connects it.
- The agent finds objects, and reads values and history.
- It makes and changes dashboards, drafts of flows and script types. The owner deploys the flows.

## Decisions

By the owner, 2026-12-27:

- **Looking comes first,** then dashboards, and then flows and scripts. Run and Control come in a later part.
- **A new agent has the level Make.**
- **Each agent is a client of its own,** which can be shut out alone.
- **Each plugin tells about its own tools.**
- **It is open to the home network and closed to the internet.**
- **The official MCP library is used.**
- **Nothing is hidden from agents at first.** It may become a setting.
- **No command has to be run to connect an agent.** The key works in any program where an MCP server can be configured, and Admin has examples.
- **Everything up to ticket 07 is built before the owner tries it,** since only looking is of little interest. Agents deploy nothing.
- **A client is removed in one step,** after a question, and never by F1 itself.

## Out of scope

Deploying flows, controlling devices, choosing what agents do not see, and agents in the cloud.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Tests leave room for other work](tickets/01-tests-leave-room-for-other-work.md) | Done |
| [02 An agent connects and looks](tickets/02-an-agent-connects-and-looks.md) | Built. To be tried from another computer |
| [03 Dashboards that can be taken back](tickets/03-dashboards-that-can-be-taken-back.md) | Done |
| [04 An agent makes dashboards](tickets/04-an-agent-makes-dashboards.md) | Done |
| [05 An agent draws flows](tickets/05-an-agent-draws-flows.md) | Done |
| [06 An agent makes script types](tickets/06-an-agent-makes-script-types.md) | Done |
| [07 Clients that are not used](tickets/07-clients-that-are-not-used.md) | Done |
| [08 A key for any program](tickets/08-a-key-for-any-program.md) | Done |
| [09 After the first trial](tickets/09-after-the-first-trial.md) | Done |
