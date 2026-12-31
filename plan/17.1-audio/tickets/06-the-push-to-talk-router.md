# 06: The push-to-talk router

**What to build:** one push-to-talk button on a dashboard works in every browser, and the reply is played in the browser that asked.

**Blocked by:** 04

- [x] An instance of `audio.global-push-to-talk@1` is created in the flow editor, and is a card on any number of dashboards
- [x] Holding the button sends the microphone of that browser to `microphone`, and the first word is not lost
- [x] `reply` is played as an `announcement` in the browser that talked last, and nowhere else
- [x] Somebody who presses while another browser talks is told which one it is
- [x] The router is released when the browser that talks disconnects
- [x] The card shows opening, talking with the volume, and playing the reply
- [x] A guest can use it: `start` and `stop` are not for administrators
