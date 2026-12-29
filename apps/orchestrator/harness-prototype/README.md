# Prototype: one real agent

Throwaway code for [ticket 02](../../../plan/14.1-the-orchestrator/tickets/02-a-prototype-of-the-simple-harness.md), on the branch `prototype/simple-harness`, which is never merged. A local model does real work in a folder of its own, and asks before it does what its mode does not allow.

1. Write the address of the program that runs the models in `.env` in the root of this branch, such as `MODEL_ADDRESS=http://localhost:8888/v1`. `MODEL_KEY` is only needed if the program wants one.
2. `bun install`, and then `bun run harness-prototype`
3. Open `http://localhost:4310`

The first start makes the folder `agent-practice` beside the root, with a small repo to work on. To begin again, remove that folder and start again. Another folder can be given: `bun run harness-prototype D:/some/folder`.

**A command that you allow can do what your user account can.** The guard only looks at paths of files, and asks about commands.

| File | Has |
| --- | --- |
| `guard.ts` | What is allowed, asked about and refused. `bun check-guard.ts` tries to get past it |
| `commands.ts` | The only place that starts a command |
| `tools.ts` | The four tools |
| `harness.ts` | The loop |
| `model.ts` | The way to the model |
| `compare.ts` | Gives the same task to several models: `bun compare.ts <model> <model>`, from the root with the path of the file. It runs the tests that the model has written, without asking |
| `log/` | Everything that has happened, one line for each entry. It is not committed |

It runs in the same process as its page, and forgets the conversation and the list of commands when it is stopped.
