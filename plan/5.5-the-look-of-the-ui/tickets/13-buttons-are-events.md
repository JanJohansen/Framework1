# 13: Buttons are events

**What to build:** When somebody presses a button on the wall, F1 gets an event that says how it was pressed, such as "long press".

**Blocked by:** 12. It comes before 5.6, since it changes what is recorded

The owner's home has 42 event entities, nearly all of them buttons. F1 showed each as the time of the last press, and not what kind of press it was.

- [x] An event entity is an event output of its device, and its data is the kind of press, as one of the choices that Home Assistant gives
- [x] The choices have names that can be read, such as "Pressed twice" for `multi_press_2`
- [x] The event has the time of the press. What was pressed before the plugin started, or while there was no contact, is not sent as if it happened now
- [x] Where Home Assistant also tells whether the button is held down right now, that is an output beside it, such as "Button 1 is held down", and not hidden among what is for finding faults
- [x] The design of the Home Assistant plugin says so

**What was found:** the red button in the office, and the other buttons and wheels from IKEA that are connected through Matter, have it as "Current switch position", which is 0 or 1. Home Assistant has the same for the older remotes, but it is disabled there, so F1 cannot see it until it is enabled in Home Assistant.

**As built:**

- A press while there was no contact is sent when the contact returns, with the time when it happened. It can then be recorded in 5.6, and is too old to start a flow.
- The SDK got `emitAt`, for an event that is told about later than it happened.
- The page shows the names of choices everywhere, and not only for buttons.
