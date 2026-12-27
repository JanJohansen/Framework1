# 01: Control

**What to build:** an agent with the level Control sets inputs and makes calls on devices, and says what came of it.

**Blocked by:** None

- [x] The levels are Look, Make, Control and Run. An agent that exists keeps the one that it has
- [x] An agent sets an input, and is told the values afterwards, or that nothing has changed
- [x] It makes a call, and is refused one that is for administrators, one that removes something, and the calls behind the tools of agents
- [x] It is refused an object with the tag `protected`, and one whose links lead to such an object
- [x] Reading an object says that it is protected
- [x] Admin lists what the agent has done, with the time, and explains the levels and the tag

**As built:** an object is also out of reach when links lead from it to a protected one. A scene or a group in Home Assistant with a protected device in it is not seen by that, since F1 does not know what is in it.
