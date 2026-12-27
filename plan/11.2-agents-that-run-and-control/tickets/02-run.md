# 02: Run

**What to build:** an agent with the level Run deploys a flow, and the user can take it back.

**Blocked by:** 01

- [x] An agent deploys the draft that it has read, and is refused when somebody has changed it since
- [x] It is told the errors and the first lines of the log
- [x] It restarts, disables and enables a flow
- [x] It gives nodes a new version of a script type, but not those that would lose changes or links
- [x] It is refused a flow that is protected, or that has a link to something that is
- [x] The flow says that an agent has deployed it, with a button that brings back what ran before and one that keeps it. Both are there after a restart
- [x] A flow that had never run before is taken back to a draft

**As built:** restarting and disabling a flow with a protected object is refused too. The buttons that take back are also there on a phone, where nothing else about a flow can be changed.
