# 06: Nodes in categories

**What to build:** Nodes and objects are easy to find, each in a tab of its own.

**Blocked by:** 05

From the owner, 2026-12-25:

- [x] Nodes are divided in categories, such as logic, time, display, audio and AI
- [x] The category is given by whoever provides the node, which is a plugin
- [x] Objects are a tree too, such as with the type as the heading
- [x] Perhaps a choice at the top of how things are divided, such as by room or by type

**Decided** by the owner, 2026-12-25:

- The nodes have their tab, with these categories: **Logic** has compare, all or any, and toggle. **Time** has delay and schedule. **Values** has set value. **Script** has script.
- F1 suggests names for categories, so that two plugins do not write "Audio" and "Sound". A plugin can also write one of its own.
- The objects have a tab too, with "Group by" above them: **room** (at first), **type**, **plugin** or **none**. Each browser remembers the choice.
- By type, an object is under what it is for people, such as Lamps, Sensors and Buttons. By room, those without a room come last.
- Groups can be opened and closed, and show how many they have. A search opens those with something in them.

**As built:** The suggested categories are Logic, Time, Values, Script, Display, Audio and AI. The nodes of a flow come from other plugins only from step 7, but each node already says its category itself. An object with several types is listed under the first. Filters below the search are under "Next".
