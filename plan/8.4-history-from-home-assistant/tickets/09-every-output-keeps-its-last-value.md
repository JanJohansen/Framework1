# 09: Every output keeps its last value

**What to build:** what a lamp's colour temperature does, for everything from Home Assistant. Feedback from the owner, 2026-12-26: "Brightness, sensors and the like should also keep their last values. We should use the same concept all over."

**Blocked by:** 07

- [x] An output keeps its last value when Home Assistant does not say one: without contact, `unknown`, or something that does not fit
- [x] After a restart of the plugin, such an output has the value that F1 recorded last
- [x] Earlier history has no gap for such a time, neither in the last days nor in the hours before them. Before the first value that is known, there is still nothing
- [x] The brightness of a lamp that is off is still 0, and a lamp that cannot be reached keeps the brightness that it had
- [x] An event is no state, so a time when nobody could hear it is still unknown
