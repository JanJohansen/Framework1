# 01: Objects that a plugin saves

**What to build:** A plugin can mark an object as persistent. It is then there after a restart of F1, offline until its plugin announces it again, with its latest values.

**Blocked by:** None

- [x] `persist: true` in `announce` saves the object, and one that is removed is gone for good
- [x] After a restart of F1 it is there, offline, with its values, and is not removed after five minutes
- [x] A plugin can read what was saved for it before it announces it again
- [x] New objects and definitions are saved at once. Values are saved within seconds, and when F1 stops, so that a value that changes often does not wear out the disk
