# 17: A real team

**What to build:** the team solves a user request in a practice repo with the local model.

**Blocked by:** 08, 16

- [x] A new practice repo is used, and only the commands that the owner has agreed to are allowed
- [x] What it did well and badly is written here, with time and tokens
- [x] What is wrong in F1 is corrected, and what is wrong with the instructions of the agents too.
- [x] The team finishes the whole user request with the simple harness
- [x] The team finishes it with Pi
- [ ] The part is checked against its spec and our rules, with the skill `standards-and-spec-review`. So far only the guard, the commands, Git and the handing out of work have been read through
- [ ] The owner has tried it

## The first run

2026-12-30, with the simple harness and Qwen4, and the usual team for software. The user request was to correct how words are counted and to add `--longest`. It is run with `bun apps/orchestrator/practice/a-team.ts`.

**The user request was not finished.** The program of the model [stopped](#unsloth-stops) while Task 2 was being tested.

| Part | Result | Time | Tokens |
| --- | --- | --- | --- |
| Refining | Two sensible tasks | About 13 seconds | The rest of the total |
| Task 1, the fault in counting | Developed, tested, approved and merged | About 1 minute | 60,109 |
| Task 2, `--longest` | Developed, but not tested to the end and not merged | Not finished | 82,139 |
| All | | | 156,799 |

What went well:

- The tasks could be understood without the user request, and each went over the board by itself.
- The tests that the agents wrote hold, and the count of words is right in what was merged.
- The agents said honestly that they could not run the tests, instead of saying that they passed.

What went badly, and has been corrected with a test for each:

- **All commands were refused,** also those on the list. An agent without a conversation told F1 an empty list, which replaced that of the project. The agents therefore never ran a test in this run.
- **When the model stopped answering, F1 only told the agent to go on,** again and again, with about 3,000 requests that failed. An agent now says why it has stopped, and its task waits for a person.
- **The tester was asked in another copy of the project** than the one that the question was about.
- **A colleague whose folder was gone could not be asked** in its old conversation.

Not corrected, since it is as intended: the agents put several commands into one and try Git, and the list refuses both.

Found by reading the code, and corrected: a task that waited for a person could go on although its team had stopped, so the amount of tokens for a day did not hold for it.

## The later runs

All on 2026-12-30 with Qwen4.

| Run | Result | Time | Tokens |
| --- | --- | --- | --- |
| Second, simple harness | Nothing was done. No model was loaded, and Unsloth loads one only for a request with a key. The user request stopped and said so | 2 seconds | 0 |
| Third, simple harness, with a key | **Finished.** Both tasks were developed, tested, approved and merged, and none was sent back. All checks of the result hold | 105 seconds | 71,051 |
| Fourth, Pi | Nothing was done, since Unsloth had stopped right before. It says nothing about Pi | 10 seconds | 0 |
| Fifth, Pi | **Finished,** and none was sent back | 100 seconds | 70,206 |
| Sixth, simple harness with Muse-Glimmer | Not finished. Unsloth had failed as the run began, and ended itself while the project manager still looked at the project | 53 seconds | 10,328 |

In the third run the agents ran the tests themselves, which they could not in the first. They were refused only commands that are not on the list.

The run with Pi showed one more fault, which is corrected with a test: the folders of merged tasks stayed, since Pi ran in them and Windows then lets nobody remove them. Pi now runs in a folder of its own.

## Unsloth stops

Unsloth has stopped three times, in the first run, at the end of the third and at the beginning of the sixth, and its logs show the same each time:

1. `Accept failed on a socket` with `WinError 64`. On Windows, Python says so when a connection is cut before it has been accepted, and it then accepts no new connections. Those that are open go on.
2. Unsloth cannot reach itself three times, ends its own server, and does not start it again. That is about 45 seconds after the first error.

- **It is a weakness of Python on Windows,** and was made to happen with a small server that has nothing to do with Unsloth, by cutting connections on purpose.
- **What cuts the connection is not known.** Each time it was in the second when the program of an agent sent the first request of a session, so F1 may be involved. It is not proven: the real team was then run 13 times against a small server that accepts connections in the same way, and none of its 73 connections was cut. Others connect to Unsloth too, such as its own window.

## What is left

- Compare with Muse-Glimmer, when the program with the models does not stop.
- Find out what cuts the connection, or use another program with the models, such as LM Studio.
