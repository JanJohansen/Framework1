# 06: The push-to-talk router

**What to build:** one push-to-talk button on a dashboard works in every browser, and the reply is played in the browser that asked.

**Blocked by:** 04

- [ ] An instance of `audio.global-push-to-talk@1` is created in the flow editor, and is a card on any number of dashboards
- [ ] Holding the button sends the microphone of that browser to `microphone`, and the first word is not lost
- [ ] `reply` is played as an `announcement` in the browser that talked last, and nowhere else
- [ ] Somebody who presses while another browser talks is told which one it is
- [ ] The router is released when the browser that talks disconnects
- [ ] The card shows opening, talking with the volume, and playing the reply
- [ ] A guest can use it: `start` and `stop` are not for administrators
