# 07: The guard and the questions

**What to build:** the simple harness has its four tools and keeps the agent in its folder, as in [Safety](../../../docs/design/orchestrator.md#safety).

**Blocked by:** 06

- [ ] Plan, Manual and Accept edits work as in the design, and the mode can be changed while the agent works
- [ ] A path outside the folder is asked about, also through `..`, a link and the names that Windows reads in another way. Paths on other computers are refused
- [ ] A question is an object with its choices, and is answered with a call. "Always allow this" adds exactly that command to the list of the project
- [ ] A no says which commands are allowed
- [ ] All commands are started in one place, without the secrets of F1, and end with all that they started
- [ ] What the check of the prototype tried to get past is tested
