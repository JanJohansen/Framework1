# 10: Feedback after more use of the dashboards

**What to build:** what the owner said, 2026-12-27, with the answers to the questions about it from the same day.

**Blocked by:** 09

- [x] The grid is four times as fine, so that the size and the place of a card can be adjusted in smaller steps. Dashboards from before look the same
- [x] The space between the cards is slightly narrower, and their corners are slightly less round
- [x] A card can be so small that it is only a button without a heading, like the node of a button in a flow
- [x] A card uses the look that a node has in a flow, for every plugin and also for devices. A look made for cards comes first, then that of the node, then the generic one, and one can choose another for each card. The marks for links are left out
- [x] The design shows the slots of cards and of nodes beside each other
- [x] The list of what can be added is filtered by where something comes from, such as Home Assistant or Flows, and shows everything from the start

**As built:** the space between cards is 8 pixels instead of 12, and the corners are as round as those of a node. The smallest card is 43 pixels high, and a card of up to 60 pixels leaves out its heading. The graph no longer has a look of its own for cards, since that of the node does the same. A look of a node decides which ports are on the card, so one cannot choose them there unless the generic look is chosen.
