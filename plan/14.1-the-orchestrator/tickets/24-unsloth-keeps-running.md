# 24: Unsloth keeps running

**What to build:** F1 does not make the program with the models stop, and keeps to the number of agents at once.

**Blocked by:** 17

From the owner, who tried it 2026-12-30:

- [x] Unsloth crashes when agents work
- [x] With one agent at once, Unsloth normally shows one request in flight, but now and then two

Seen in the run that the owner asked for:

- [x] An agent wrote over a file of the project to try something, and left it like that. The instructions of the usual developer now say that it must not. They hold for teams that are made from now on
- [ ] The owner has tried it

## What was wrong

- **F1 made Unsloth stop.** `localhost` stands for two addresses, `127.0.0.1` and `::1`. Bun, which F1 runs on, connects to both when both answer, and cuts the one that it does not need. On Windows, a Python server that is cut off like that accepts nothing more on that address, and Unsloth then ends itself. A small server that listens on both, as Unsloth does, failed in the same way within a second with `localhost`, and not at all with `127.0.0.1`. F1 now uses `127.0.0.1` when `localhost` is set.
- **An agent that had handed over its task was not counted** while it said its last words. It is now, so the next one begins when it is finished.
