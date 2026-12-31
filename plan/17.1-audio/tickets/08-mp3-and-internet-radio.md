# 08: MP3 and internet radio

**What to build:** the player also plays MP3 and other formats, and the URL of a radio station.

**Blocked by:** 07

The decoder is ffmpeg, as a program that F1 starts, as the owner decided 2026-12-31.

- [ ] MP3, FLAC, Ogg and AAC files are played
- [ ] A URL is played for as long as it sends, and again after an interruption
- [ ] Nothing is decoded while nobody receives it
- [ ] The Docker image has ffmpeg
- [ ] Without ffmpeg on the computer, the player says so, and WAV files still work
