# 05: The clock and its window

**What to build:** Each output and event in the Explorer has a button with a clock. It opens a wide window with the history.

**Blocked by:** 03

- [x] Hour, day, week, month and year, with arrows to go back, and a way to return to now
- [x] It follows what happens now, and has a web address of its own
- [x] Numbers are a graph, with the lowest and highest values where entries are compacted
- [x] True, false and choices are a coloured band, with how long each lasted
- [x] Events and texts are a list
- [x] Gaps are seen
- [x] It works with the keyboard and on a phone, in dark and light

**As built:** When an event happened very often, the list has counts, and nothing is cut off. Debug ports have no clock, since they are not recorded. The SDK now adds what the state is now after compacted entries, since the last of them only says what it was on average.
