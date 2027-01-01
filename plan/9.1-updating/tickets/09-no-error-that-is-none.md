# 09: No error that is none

**What to build:** the log of an update does not have the line `[0.26ms] ".env"`, which is marked `stderr`.

**Blocked by:** [06](06-the-log.md)

Found by the owner on the PC, 2027-01-01. `bun install` writes the names of the files with settings that it has read, and it does so to `stderr`. It has no option to leave it out, also not `--silent` or `--no-env-file`.

- [x] The line is not in the log, and not in the reason when the packages could not be installed
- [x] Everything else that `bun install` writes is in the log as before, also errors
