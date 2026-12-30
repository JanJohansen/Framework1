# 16: The graph and the overview

**What to build:** the team is seen as a graph, and all teams in an overview.

**Blocked by:** 11, 15

- [x] The graph shows who works, waits or is free, with a colour and a text, and work that is given. The person is in it
- [x] The graph or the board, the time line and the agent are seen at once, and what is selected in one is selected in all
- [x] The overview has the numbers of the design, and each leads to what it counts
- [x] The footer shows the harnesses that run
- [x] Pictures have been looked at, also in light colours and as on a phone

## As built

- **F1 places the agents in the graph by itself:** the person at the left, then those who get work from them, and so on. Placing them by hand comes with the [editor](18-the-graph-as-an-editor.md).
- **A task on its way** is a number that moves along the line when somebody else gets it. Questions between agents are only seen in the time line.
- **The address** has what is selected and whether the graph is seen, such as `teams/team-1/member-2:graph`.
- **On a phone** there is room for one thing at a time, so the time line is only in the debugger, and what is selected covers the rest.
- **The footer** says how many agents each harness runs, also while another view is open.
