# 02: A prototype of the simple harness

**What to build:** one real agent that does a small task in a folder of its own with a local model, and asks before it does what its mode does not allow. It is throwaway code, on a branch `prototype/simple-harness`.

**Blocked by:** None. The owner said that it begins, 2026-12-30, and decided:

- **Qwen4 is the first model,** `unsloth/Qwen4-35B-A3B-GGUF` in the size `UD-IQ4_XS`. `unsloth/Muse-Glimmer-1.5-30B-GGUF` gets the same task afterwards.
- **It is tried on a page,** with the view of the agent and the time line from the [first prototype](01-a-prototype-of-what-is-seen.md).
- **The agent works on a small command-line tool in TypeScript** with tests, a bug to fix and a feature to add, in the folder `agent-practice` beside this repo.

- [x] The agent reads, writes and searches files, and runs commands, on Windows itself
- [x] The model is chosen from the list that Unsloth gives. The address is a setting, and neither it nor a key is in the repo
- [x] The modes Manual, Accept edits and Plan work as in the [design](../../../docs/design/orchestrator.md#safety)
- [x] The guard refuses or asks about a path outside the folder, also through `..` and a link
- [x] "Always allow this" works for exactly that command
- [x] All commands are started in one place, where a fence can be put later
- [x] Everything that happens is written in a log that the debugger could show
- [ ] The same task has been given to two models, and it is written down which one used its tools better
- [ ] The owner has tried it, and what was learned is in the design

**How it is tried:** the branch is in the folder `Framework1-simple-harness` beside this repo. `bun run harness-prototype` there, and then `http://localhost:4310`. The code is in `apps/orchestrator/harness-prototype`, and its `README.md` says more.

**Seen while it was made:**

- **Qwen4 uses its tools well.** It solved the practice task in both runs that count, in about 14 seconds with 10 and 12 requests to the model. A first run also succeeded, but its task was wrong: no test failed before it began.
- **Muse-Glimmer has not been tried.** The owner has allowed F1 to have Unsloth load another model, 2026-12-30. It was then tried, and Unsloth answered that it only does so for a request with an API key. The owner makes one in Unsloth and writes it as `MODEL_KEY` in `.env` in the folder of the branch. "Switch model by request", under Settings > API, may have to be on too. Then `bun apps/orchestrator/harness-prototype/compare.ts unsloth/Muse-Glimmer-1.5-30B-GGUF unsloth/Qwen4-35B-A3B-GGUF` there compares them.
- **Qwen4 got the task twice more, 2026-12-30,** in 15 and 16 seconds. Its program was right both times, but once it left two tests of its own that were wrong. It had asked for several commands on one line, was told no, and stopped, although `bun test` alone was on the list. It said openly that it had not seen the tests pass. A no must therefore say which commands are allowed.
- **A command must be exactly as on the list,** and the model writes the same one in several ways: `bun test`, `bun run test`, or two commands on one line. It then asks more often than one expects.
- **In Plan the tests cannot be run** until their command is on the list, so the agent can only reason about what fails.
- **After a no, the agent does not try another way to the same,** and says what it could not check. It has been told to in its instructions.
- **Paths on other computers are refused** and not asked about, since only looking at such a path contacts that computer. Writing in `.git` is asked about also in Accept edits, since Git can run what is written there.
