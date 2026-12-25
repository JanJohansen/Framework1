# 07: Simpler nodes

**What to build:** feedback from the owner after trying 7.2, 2026-12-25. Flows look simpler, since a node shows only what the user wants to see and gets inputs when it needs them.

**Blocked by:** None

- [x] Any input, call or output can be hidden, also the most important ones. This goes for blocks as well as for devices
- [x] A port with a link cannot be hidden, since the link must end somewhere, and the panel says so
- [x] A block that takes several inputs of the same kind gets another one when its last one is taken: Graph, And and Or
- [x] The number of inputs is no longer a setting, and an input that nothing is linked to makes no difference to And and Or

**As built:** And and Or begin with two inputs, since one of them alone has no use. A graph begins with one. An And that had more inputs than links was always false, and now looks only at those with links.
