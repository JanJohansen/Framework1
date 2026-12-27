# 01: The button that restarts F1

**What to build:** an administrator sees a mark in the top bar when there is a new version, reads what is new, and restarts F1 with it.

**Blocked by:** None

- [x] The mark comes by itself within a minute after a commit that changes what runs, and not after one that only changes documents
- [x] It shows the first lines of the new commits, the latest first
- [x] Only administrators see it, and only they can restart F1
- [x] While files that belong to F1 are changed and not committed, the button cannot be used, and says why
- [x] The new page and plugins are made before anything stops. If that fails, F1 goes on as before, and the reason is shown
- [x] F1 then starts again in the same window, and Ctrl+C there still stops all of it
- [x] A page that is loaded while a new version is being made still works

**As built:** tried with `bun start` in a copy of the repo with its own port and empty data. A version that could not be compiled was refused with the reason while F1 went on, and the next one was running about two seconds after the button. The signal that Ctrl+Break sends ended all of it with exit code 0.
