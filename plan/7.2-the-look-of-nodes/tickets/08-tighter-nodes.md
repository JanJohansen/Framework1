# 08: Tighter nodes

**What to build:** feedback from the owner after trying step 7, 2026-12-25. A node takes no more room than it needs, and can be made to show only what is used.

**Blocked by:** None

- [x] The gap between the last port and "14 more" is small, whatever the size of the node
- [x] One button in the panel hides all ports of a node that have no link, so that it does not say "14 more" either
- [x] Another button brings back those that the node shows by itself

**As built:** the text is right below the last port, and what is left over when a node is taller is below the text. The buttons are for blocks too. "Hide all without a link" keeps a list of what is hidden, so a port that a device gets later is counted as "1 more".
