# Spec: Agents in flows

Agents are generic objects that can be linked in flows, also in Home 1, and have the tools that a developer or administrator configures. Together with [audio](../17.1-audio/spec.md), one can ask the house something from any tablet and hear the answer. The owner agreed to it 2026-12-31.

[Design](../../docs/design/talking.md#agents-in-flows)

## What it does

- A flow sends a text to an agent, and uses its answer.
- Home 1 has agents of its own, when an administrator has added the plugins.
- An agent can use tools of F1, such as reading and controlling devices, when they are configured.

## Decisions

By the owner, 2026-12-31:

- Linking to an agent is the authorization, and there is no opt-in for each agent.
- An agent has the tools that are configured for it, and otherwise none for the home.
- The agent plugins become generic. `apps` in the description of a plugin says which apps it is compatible with.

Chosen by the assistant:

- Home 1 begins with `simple-harness`, which only needs the address of a model.
- An agent without a given folder gets an empty one of its own, 2027-01-02.
- An agent definition with tools of F1 has a client of its own, which an administrator approves with the role Agent, 2027-01-02. [Why](../../docs/design/talking.md#the-client-of-a-definition)
- The permission mode does not limit the tools of F1, 2027-01-02. A house agent in the mode Plan can control a lamp and run no commands.

## What was found in the code

- **The plugins depend on `@orchestrator/sdk`,** which moves with them and gets a name like the other SDKs of generic plugins. The test of the borders between modules decides what is allowed.
- **`tools/pictures`, the plugin guide, the README and `package.json` have the old paths.**
- **The harnesses give an agent only the tools that the orchestrator says,** and the orchestrator carries out each use. Tools from other plugins therefore go through the orchestrator too.
- **The common tools, such as finding and controlling objects, are in the plugin `mcp` of Home 1,** which serves external agents with a level for each.
- **An agent needs a folder that exists** on the computer, also in the container.

## Out of scope

Agents that are shared between F1 apps, which needs the gateway, number 37 in the [plan](../README.md#later). Pi in the Docker image.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The agent plugins are generic](tickets/01-the-agent-plugins-are-generic.md) | To be tried |
| [02 An agent in a flow](tickets/02-an-agent-in-a-flow.md) | To be tried |
| [03 Agents in Home 1](tickets/03-agents-in-home-1.md) | To be tried |
| [04 Tools for an agent](tickets/04-tools-for-an-agent.md) | To be tried |
