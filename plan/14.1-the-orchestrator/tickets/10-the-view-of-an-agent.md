# 10: The view of an agent

**What to build:** one agent is made, followed and controlled on the page, as in the prototype.

**Blocked by:** 07, 09

- [x] An agent definition is made and changed in the group for configuration
- [x] Its conversation is seen while it is written, and stays after a restart
- [x] There is a field to write in, and buttons to interrupt and stop
- [x] A question is an object of the orchestrator, with its choices, and is answered with a call
- [x] A question shows the whole command or change, and is answered there or from its notification
- [x] The mode, the model and the allowed commands can be seen and changed
- [x] The address leads to the same agent, and pictures have been looked at, also as on a phone

## As built

- **An agent is a member,** an object of the orchestrator that is saved: its name, definition, folder, mode, models and allowed commands. A harness runs an agent for it, and the orchestrator asks for a new one whenever there is none, such as after a restart. The log belongs to the member, so it stays the same with another harness.
- **After a restart of F1, an agent of the simple harness has forgotten its conversation.** It can still be read, and the next message begins a new session, which the page marks.
- **A definition that is changed** gives its agents the new mode and models, but not where somebody has chosen something else for one of them. New instructions hold from the next session.
- **Agents is a part of the view of its own,** since the overview must lead to what it counts, and an agent can be used without a team.
- **A notification about a question leads to the agent,** where it is answered. It shows the command, or which file it is about.
- **Until there are projects,** an agent is given a folder. It must be there, and cannot be a whole disk.
- **Skills are not in a definition yet.** Neither harness uses them, so they wait for one that does.

## Seen in the pictures

- A notification covers the button Send for as long as it is there. That is so in all of F1, and is in "Later" in the plan.
