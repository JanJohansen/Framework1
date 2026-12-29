# 0018: Each agent is a client of its own

**Status:** accepted, 2026-12-27, with the [design](../design/mcp.md).

## Context

An AI agent uses F1 through the plugin `mcp`, which was called `agents` when this was decided. What makes a dashboard or a flow is only for administrators, and an installed plugin is not one.

## Decision

The plugin has one connection to the hub for each agent, as a client such as `client/agent-claude`, which is approved as an administrator. The agent has a key for the plugin and never gets the secret of the client. The plugin allows only what the level of the agent does.

## Considered options

- **The plugin becomes an administrator.** All agents would be the same to F1, and could not be told apart or shut out alone. Every plugin could ask for the same.
- **The agent connects to the hub itself.** It would have all the rights of an administrator, with nothing to limit them.

## Consequences

- Approving, disabling and withdrawing work as for other clients, and the core is not changed.
- The limits of an agent are only as good as the plugin that checks them.
