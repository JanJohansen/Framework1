# 07: A lamp keeps its colour temperature

**What to build:** the colour temperature of a lamp has no gaps in its graph. Feedback from the owner, 2026-12-26: "It should just log set values. Just leave it at what it was last, so it is a state output."

**Blocked by:** None

Found in the history of the owner: the gaps begin when F1 or the plugin was restarted, and end when the lamp is turned on. Home Assistant does not say the colour temperature of a lamp that is off, so a plugin that has just started does not know it.

- [x] After a restart, a lamp that is off has the colour temperature that it had last, and its graph has no gap
- [x] If it was changed while F1 was not running, what Home Assistant says counts
- [x] Earlier history has no gap when the lamp was off at the beginning, or could not be reached
- [x] "Fetch again" fills the gaps that are there already
