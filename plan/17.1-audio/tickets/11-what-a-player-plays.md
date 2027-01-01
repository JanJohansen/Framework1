# 11: What a player plays

**What to build:** one player for many sounds, chosen from a list or by a flow, and music that is not in the backups.

**Blocked by:** None. The owner agreed to the design 2027-01-01

- [x] A player plays either a file or a URL, in one input `source`, and never has both
- [x] The same player can play different sounds, chosen from a list or by a flow
- [x] Small files are uploaded to Sounds, which is in the backups
- [x] A file of several hours can be played from Music, a folder on the computer that F1 runs on. An administrator chooses it, F1 only reads it, and it is not in the backups
- [x] Audio files are not objects any more
- [x] What is there is migrated: uploaded files are in Sounds, and each player plays what it played before, the URL when it had both

**As built:** a flow chooses the sound with the call `playSource`, and not with an optional argument of `play`, which was agreed first. An event of a flow only fills arguments that are required. A link of a flow to `file` or `address` of a player must be drawn again, to `source`.
