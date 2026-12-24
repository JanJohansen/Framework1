# 02: What is recorded

**What to build:** A plugin says how an output should be recorded, an administrator can decide something else, and the Core DB records accordingly.

**Blocked by:** 01

- [ ] An output can have `recording` in its definition, as the suggestion of its author
- [ ] The three policies are objects that F1 makes, and an administrator can change their ages
- [ ] `recording` on an object and on a type is changed only by administrators, survives a restart and is there again when the object returns
- [ ] The most specific level counts, and a change of any of them takes effect at once
- [ ] Events and on-demand values that are recorded are asked for all the time, without anybody subscribing
- [ ] An object that goes offline gets a gap
