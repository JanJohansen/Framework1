# 14: A player plays a folder

**What to build:** a player has a folder, and its source is one of the files in it. The owner suggested it 2027-01-01.

**Blocked by:** None

- [x] The input `folder`: Sounds, Music or a folder in Music, with its subfolders. Without one, all files are choices, as before
- [x] The choices of `source` are the files in the folder, on the page Audio, in the flow editor and in the Explorer
- [x] The input `isShuffled`: each file is played once in random order before any is played again
- [x] The calls `next` and `previous`
- [x] The output `playedSource`: what is played now, which is empty when nothing is
- [x] The input `hasAutoplay`, which the assistant added: it goes on with the next file when one has ended. It is off from the start, so that a doorbell plays only its own sound
- [x] With `hasAutoplay`, `isRepeated` repeats the folder instead of the file
- [x] Players that were saved before play what they did
