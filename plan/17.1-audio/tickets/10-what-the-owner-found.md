# 10: What the owner found

**What to build:** what the owner finds while audio is tried, from 2027-01-01.

**Blocked by:** the [open questions](../../questions.md#audio) about each point

- [ ] A player with a URL can be tried with Play on the page Audio, without only getting "Nobody receives the audio. Link it to something that plays it"
- [ ] The volume of `audio` while an announcement is played is configurable. It is always 20 % now

## What was found

`play` of a player that is not linked does what the [design](../../../docs/design/talking.md#the-player) says: with a URL it waits, and it begins when its `audio` is linked to a browser or a group. The page shows it as an error, and offers no way to hear a player that is not linked.
