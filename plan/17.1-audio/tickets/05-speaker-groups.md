# 05: Speaker groups

**What to build:** a flow plays something in all browsers with one link, or in a group such as "Upstairs".

**Blocked by:** 04

- [ ] The instance "All browsers" is there by itself, and has every connected `audio.browser@1` as a member, also one that connects while something is played
- [ ] A group with configured members is created and changed by a user, in the flow editor
- [ ] Each input is passed on to the same input of the members
- [ ] A member that is offline or fails does not disturb the others, and the group says which one it is
- [ ] `isPlaying` is true while something is played, and not only while a link is open
