# 06: One command for a lamp

Feedback from the owner, 2026-12-29: the mirror lamps in a bathroom go to full brightness and at once to 1 %, when a flow sets `on` and `brightness` at the same time. They are from IKEA, with firmware 3.0.21. Lamps of the same type with older firmware do not.

**What to build:** what is asked of a lamp at the same time is one command to Home Assistant.

**Blocked by:** Nothing

- [x] What is asked of the same lamp within 10 milliseconds is one command: on, brightness, colour temperature and colour
- [x] Off wins when it comes together with something else
- [x] A lamp gets one command at a time. What is asked while Home Assistant works is collected for the next one, and the latest of each counts
- [x] Only the latest of colour and colour temperature is sent, since Home Assistant refuses both
- [x] A command that is refused is an error of each input that was in it
- [x] A lamp that can fade has the input "Transition time", in seconds. It is used in every command that follows, also when the lamp is turned off, and does nothing by itself
- [x] The transition time is still there after the plugin has been restarted

**As built:** a transition time that has been set cannot be made empty again, but 0 changes the lamp at once. Whether it helps the lamps of the owner cannot be tested here, and is to be seen in the home.
