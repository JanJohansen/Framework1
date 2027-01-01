# 03: Only audio objects are prominent

**What to build:** the objects that only send events to audio objects, such as a block in a flow, do not take as much room as the audio objects. The owner found the overview cluttered by them, 2027-01-01, and that it works otherwise.

**Blocked by:** None

- [x] An object that is not an audio object has no box of its own. The audio object has a line for the call or input, which says what it is linked to, such as "Play: Notifications, in the flow Alarm"
- [x] The line is a link to the flow or to the object
- [x] The line is highlighted when an event goes through it, as the link was
- [x] The same goes for what an audio object sends an event to, such as "Heard"
