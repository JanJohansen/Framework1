# 10: What the owner found

**What to build:** what the owner found while audio was tried, 2027-01-01.

**Blocked by:** None

- [x] A player with a URL can be heard from the page Audio, without only getting "Nobody receives the audio. Link it to something that plays it"
- [x] The volume of `audio` while an announcement is played is configurable, and is 10 % from the start
- [x] The right panel has the same button as the left one, at its edge

**As built:**

- **"Listen in this browser"** plays a player once, only there. `play` would also be heard where the player is linked to, such as a siren in all browsers.
- **A player that waits for a link says so,** in `isWaiting`, and it is no longer an error.
- **The volume** is on the page Audio, under Speaker groups, and in Admin.
