# 08: A real model

**What to build:** the simple harness works with a local model through Unsloth, or another program with the same interface.

**Blocked by:** 07

- [x] The address and the key are settings in Admin, and the key is secret
- [x] The model is chosen from the list that the program gives, and the definition has models in order. The next is used when the first does not answer, and the log says which
- [x] It is said clearly when Unsloth needs a key to load another model
- [x] The tests use a made-up program with the same interface, and no real model
- [x] The practice task is solved with the real model, and what was seen is written here

## As built

- **The address and the key are settings of the simple harness,** under Configuration in Admin. The key is sent only to that address, and is in no entry and no error.
- **The models are given in order when an agent is made.** With none, it uses the one that is loaded. The agent definition, where a person chooses them, comes in ticket 10.
- **Unsloth has only been tried without a key.** Its answer to a request for another model is recognised and explained. That it loads one when it gets a key has not been tried, since there is no key yet.

## What was seen, 2026-12-30

`bun apps/orchestrator/practice/one-agent.ts simple-harness` gives the practice task to one agent in a new folder, and judges the result. It allows only the tests and the practice program, and answers every question with no. Qwen4 did it once:

| | |
| --- | --- |
| Time | 26 seconds |
| Requests to the model | 16 |
| Tools used | 20, none of them refused |
| Tokens | 55,591, in and out together |
| Result | The bug is fixed, the option works, also with an empty file and with other punctuation, and all tests pass |

- **One run says little.** Of the two runs of the prototype, one left two wrong tests, because the agent gave up after a no. A no now says which commands are allowed, but this run did not get one, so it does not show whether that helps.
- **The first attempt found a mistake in the harness:** an agent that got its task before the list of models had arrived said that there were none. It now waits for the list.
