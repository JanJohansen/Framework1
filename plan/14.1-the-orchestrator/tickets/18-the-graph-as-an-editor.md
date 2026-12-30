# 18: The graph as an editor

**What to build:** a team is made and changed in its graph, which looks and works like the flow editor. What both need moves to the SDK, which is designed first.

**Blocked by:** 17

The [editor](../../../docs/design/orchestrator.md#the-editor-of-a-team) and the [drawing area](../../../docs/design/drawing-area.md) have the design.

- [x] The design is agreed with the owner, 2026-12-30. What is not a decision of the owner is built to be tried
- [x] The drawing area is in the SDK, and the flow editor uses it and works as before
- [x] Each agent is a node, and a plan from before is read as such
- [x] Agents and lines can be added, moved and removed
- [x] The columns are changed below the graph
- [x] A team that works is not disturbed by a change, and can be updated when it has no open tasks

## Built

Built 2026-12-30. It is under Configuration, at a team definition or at “New team”. The address has the agent that is selected, and not yet which part of the drawing is seen.

- **The owner tries** how it is to draw a team, and whether the columns below the graph are easy to understand.
- **A plan from before** is read with a place for each agent when the app starts, and every team keeps its agents.
