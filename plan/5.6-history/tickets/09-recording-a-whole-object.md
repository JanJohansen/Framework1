# 09: Recording a whole object or type

**What to build:** An administrator chooses in the Explorer how everything on an object, or on all objects with a type, is recorded. F1 could do it since [ticket 02](02-what-is-recorded.md), but the page only offered it for one output at a time.

**Blocked by:** 06

- [x] An object with outputs has a part "Recording" below its cards, and so has a type
- [x] It lists the outputs that have a choice of their own, which comes first, and each can be taken away
- [x] Somebody who is not an administrator sees what has been chosen, and cannot change it
- [x] A plugin can replace or remove the part, with the slot `recording`
