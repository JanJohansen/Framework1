# 02: A prototype of the simple harness

**What to build:** one real agent that does a small task in a folder of its own with a local model, and asks before it does what its mode does not allow. It is throwaway code, on a branch `prototype/simple-harness`.

**Blocked by:** 01, and that the owner says that it begins

- [ ] The agent reads, writes and searches files, and runs commands, on Windows itself
- [ ] The model is chosen from the list that Unsloth gives. The address is a setting, and neither it nor a key is in the repo
- [ ] The modes Manual, Accept edits and Plan work as in the [design](../../../docs/design/orchestrator.md#safety)
- [ ] The guard refuses or asks about a path outside the folder, also through `..` and a link
- [ ] "Always allow this" works for exactly that command
- [ ] All commands are started in one place, where a fence can be put later
- [ ] Everything that happens is written in a log that the debugger could show
- [ ] The same task has been given to two models, and it is written down which one used its tools better
- [ ] The owner has tried it, and what was learned is in the design
