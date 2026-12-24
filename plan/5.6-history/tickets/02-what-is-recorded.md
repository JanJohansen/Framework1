# 02: What is recorded

**What to build:** A plugin says how an output should be recorded, an administrator can decide something else, and the Core DB records accordingly.

**Blocked by:** 01

- [x] An output can have `recording` in its definition, as the suggestion of its author
- [x] The three policies are objects that F1 makes, and an administrator can change their ages
- [x] `recording` on an object and on a type is changed only by administrators, survives a restart and is there again when the object returns
- [x] The most specific level counts, and a change of any of them takes effect at once
- [x] Events and on-demand values that are recorded are asked for all the time, without anybody subscribing
- [x] An object that goes offline gets a gap

**As built:**

- The shared types suggest it for `on`, `brightness` and `colorTemperature`.
- What administrators decide about a type, also its user tags, was lost when a plugin announced the type again. That is corrected.
