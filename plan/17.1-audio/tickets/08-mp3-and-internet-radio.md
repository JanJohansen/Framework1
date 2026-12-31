# 08: MP3 and internet radio

**What to build:** the player also plays MP3 and other formats, and the URL of a radio station.

**Blocked by:** 07

The decoder is ffmpeg, as a program that F1 starts, as the owner decided 2026-12-31.

- [x] MP3, FLAC, Ogg and AAC files are played
- [x] A URL is played for as long as it sends, and again after an interruption
- [x] Nothing is decoded while nobody receives it
- [x] The Docker image has ffmpeg
- [x] Without ffmpeg on the computer, the player says so, and WAV files still work

## What was found

An image that was made on a computer with `apps/<app>/data` contained that folder, with what the app had saved, also passwords. The ignore file only left out `data` in the root. Images made by GitHub never had it, since the folder is not in Git. `apps/*/data` is now left out, and the test of the image checks it.
