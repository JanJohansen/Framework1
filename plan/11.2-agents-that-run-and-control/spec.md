# Spec: agents that run and control

An AI agent can control devices, and deploy the flows that it has drawn, when an administrator has given it the level for that. The owner approved it 2026-12-27.

[Agents design](../../docs/design/agents.md#run-and-control) · [The first part](../11.1-agents/spec.md)

## What it does

- "Turn on the lamp in the office" is done, and the agent says what the lamp answered.
- "Turn it off when nobody has moved for 10 minutes" is drawn and also deployed.
- The user brings back what ran before an agent deployed something.
- The user protects an object, such as the freezer, from agents.

## Decisions

By the owner, 2026-12-27:

- **The levels are Look, Make, Control and Run,** in that order. An agent that deploys flows can control devices through them anyway.
- **An object with the tag `protected` is out of reach.** An agent neither controls it nor deploys a flow with a link to it.
- **What an agent has deployed can be taken back.** The drawing that ran before is kept.
- **The first trial in the real home is with Lamp 3 in the office.** The owner does it with an agent of their own. Everything before that is in a made-up home.
- **Both levels are built before the owner tries them.**

No agent gets more by itself: each keeps its level, and a new one begins with Make.

## Out of scope

Protecting objects from people, rules for each agent about which objects it may control, and removing, configuring or approving anything, whatever the level is.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Control](tickets/01-control.md) | Done |
| [02 Run](tickets/02-run.md) | Done |
| [03 The first trial at home](tickets/03-the-first-trial-at-home.md) | Not started |
| [04 F1 starts with the types that a home has saved](tickets/04-saved-types.md) | Done |
