# 07: The guard and the questions

**What to build:** the simple harness has its four tools and keeps the agent in its folder, as in [Safety](../../../docs/design/orchestrator.md#safety).

**Blocked by:** 06

- [x] Plan, Manual and Accept edits work as in the design, and the mode can be changed while the agent works
- [x] A path outside the folder is asked about, also through `..`, a link and the names that Windows reads in another way. Paths on other computers are refused
- [x] A question is told with its choices, and is answered with a call. "Always allow this" adds exactly that command to the list of the agent. The object, and the list of the project, belong to the orchestrator and come in tickets 10 and 13
- [x] A no says which commands are allowed
- [x] All commands are started in one place, without the secrets of F1, and end with all that they started
- [x] What the check of the prototype tried to get past is tested

**As built:** the guard, the questions and what starts commands are in the SDK of the app, so that Pi and later harnesses use the same. A path is looked at again after the person has answered, since a link can have been put there meanwhile.
