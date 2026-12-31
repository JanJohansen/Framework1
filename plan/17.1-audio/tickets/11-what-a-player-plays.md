# 11: What a player plays

**What to build:** one player for many sounds, chosen from a list or by a flow, and music that is not in the backups.

**Blocked by:** the owner agrees to the design below

From the owner, 2027-01-01:

- [ ] A player plays either a file or a URL, and never has both
- [ ] The same player can play different sounds, chosen from a list
- [ ] A file of several hours can be played without being in the backups, while small notification sounds are in them
- [ ] It is decided whether audio files are objects, or files in a folder that a player chooses from

## Suggested design

- **Files are not objects.** Nothing is linked to one, and it has no state that changes. A folder with music would add thousands of objects.
- **Two folders, shown as one list in F1:**

| Folder | For | In the backups |
| --- | --- | --- |
| Sounds | Small files that are uploaded on the page Audio, up to 50 MB | Yes |
| Music | A folder on the computer that F1 runs on, chosen by an administrator in `audio/settings`. F1 only reads it | No |

- **A player has one input `source`,** instead of `file` and `address`. Its value is a file, such as `sounds/doorbell.wav` or `music/jazz/evening.flac`, or a URL. The control is a choice between File, with the list, and URL.
- **`play` gets an optional argument `source`,** so that a flow chooses the sound: a doorbell and a washing machine link to the same player. Without it, the player plays its own `source`. Two sounds at the same time still need two players.
- **What is there is migrated:** uploaded files become files in Sounds, and each player keeps what it plays now, the URL when it has both.
