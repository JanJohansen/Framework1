# 02: A prototype of the simple harness

**What to build:** one real agent that does a small task in a folder of its own with a local model, and asks before it does what its mode does not allow. It is throwaway code, on a branch `prototype/simple-harness`.

**Blocked by:** None. The owner said that it begins, 2026-12-30, and decided:

- **Qwen4 is the first model,** `unsloth/Qwen4-35B-A3B-GGUF` in the size `UD-IQ4_XS`. `unsloth/Muse-Glimmer-1.5-30B-GGUF` gets the same task afterwards.
- **It is tried on a page,** with the view of the agent and the time line from the [first prototype](01-a-prototype-of-what-is-seen.md).
- **The agent works on a small command-line tool in TypeScript** with tests, a bug to fix and a feature to add, in the folder `agent-practice` beside this repo.

- [ ] The agent reads, writes and searches files, and runs commands, on Windows itself
- [ ] The model is chosen from the list that Unsloth gives. The address is a setting, and neither it nor a key is in the repo
- [ ] The modes Manual, Accept edits and Plan work as in the [design](../../../docs/design/orchestrator.md#safety)
- [ ] The guard refuses or asks about a path outside the folder, also through `..` and a link
- [ ] "Always allow this" works for exactly that command
- [ ] All commands are started in one place, where a fence can be put later
- [ ] Everything that happens is written in a log that the debugger could show
- [ ] The same task has been given to two models, and it is written down which one used its tools better
- [ ] The owner has tried it, and what was learned is in the design
