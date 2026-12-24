# 07: Check and clean up

**What to build:** Everything has been looked at, and nothing is left of what was replaced.

**Blocked by:** 06

- [x] Every page has been looked at in the width of a desktop, a tablet and a phone, in dark and in light
- [x] The Explorer has been looked at with a real home, which was only read from
- [x] Nothing has to be scrolled sideways, and everything that can be touched is large enough for a finger
- [x] What is no longer used is removed
- [x] The design documents say what F1 does now
- [x] A review of the code against the spec and our rules has been done, and what it found is corrected

## What the check found

- The options of Architecture were cut off in the top bar of a tablet. They are above the drawing now
- On a small phone, the button that sends a text stuck out of its row
- A colour that was being chosen with the arrow keys was lost when the lamp changed its own colour meanwhile
- Two browser tests failed now and then, because a click came while the page was still moving, and because a key was pressed before the page showed the last change. Both were faults in the tests
- Every object of a saved copy of the owner's home, 154 in all, was opened in the width of a desktop and of a phone, without anything outside its card. The copy was played through the made-up Home Assistant, so nothing reached the real one
