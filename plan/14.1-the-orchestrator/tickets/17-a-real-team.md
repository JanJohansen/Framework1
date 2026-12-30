# 17: A real team

**What to build:** the team solves a user request in a practice repo with the local model.

**Blocked by:** 08, 16

- [x] A new practice repo is used, and only the commands that the owner has agreed to are allowed
- [x] What it did well and badly is written here, with time and tokens
- [x] What is wrong in F1 is corrected, and what is wrong with the instructions of the agents too.
- [x] The team finishes the whole user request with the simple harness
- [x] The team finishes it with Pi
- [ ] The part is checked against its spec and our rules, with the skill `standards-and-spec-review`. So far only the guard, the commands, Git and the handing out of work have been read through
- [x] The owner has tried it, and finds it okay so far, 2026-12-30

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

Then the cause of the crashes was found, and corrected in [ticket 24](24-unsloth-keeps-running.md). All runs after that, with the simple harness:

| Model | Agents at once | Result | Time | Tokens |
| --- | --- | --- | --- | --- |
| Qwen4, before the correction | 1 | Finished, but an agent had written over `notes.txt`, and Unsloth stopped | 60 seconds | 106,616 |
| Qwen4 | 1 | Finished, all checks hold | 54 seconds | 95,205 |
| Qwen4 | 1 | Finished, all checks hold | 62 seconds | 109,070 |
| Qwen4 | 1 | Finished, all checks hold | 68 seconds | 102,064 |
| Qwen4 | 4 | Finished, all checks hold | 73 seconds | 129,291 |
| Muse-Glimmer | 4 | Not finished in 7 minutes. All checks hold, and three of its four tasks were done. The fourth was only more tests | 420 seconds | 233,923 |
| Qwen4, which had to be loaded first | 4 | Finished, all checks hold | 115 seconds | 110,827 |

- **Qwen4 fits better than Muse-Glimmer here,** going by one run. Muse-Glimmer is thorough, but thinks for long, up to 38 seconds for one request, and made a task for tests although its instructions say not to.
- **More agents at once did not help,** since the second task waits for the first, so there was nothing for Developer 2. [Below](#several-agents-at-once) they did.

## Several agents at once

2026-12-30, Qwen4 and the simple harness, with a user request of three functions that have nothing to do with each other. It is run with `three` as the last word after `a-team.ts`. The rounds took turns, in the order of the table.

| Agents at once | Time | Two or more asked the model together | Tokens |
| --- | --- | --- | --- |
| 1 | 85 seconds | 0 seconds | 96,516 |
| 4 | 59 seconds | 34 seconds | 85,732 |
| 1 | 95 seconds | 0 seconds | 117,507 |
| 4 | 75 seconds | 44 seconds | 123,447 |

- **All four finished,** all checks of the result hold, no task was sent back, and nothing was in conflict when it was merged.
- **Four at once took about a quarter less time,** 67 seconds instead of 90 on average. Two rounds of each are few, so it is only roughly so. It is not faster than that since the agents share one graphics card, and there are two developers and one tester.
- **With 1, no two agents asked the model together,** so the limit holds.

## Unsloth stops

Unsloth stopped four times, with `Accept failed on a socket` and `WinError 64` in its log each time. F1 was the cause, as [ticket 24](24-unsloth-keeps-running.md#what-was-wrong) says. After the correction there were ten runs without it.

## What is left

- The check against the spec and our rules.
