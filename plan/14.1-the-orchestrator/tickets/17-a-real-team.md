# 17: A real team

**What to build:** the team solves a user request in a practice repo with the local model.

**Blocked by:** 08, 16

- [x] A new practice repo is used, and only the commands that the owner has agreed to are allowed
- [x] What it did well and badly is written here, with time and tokens
- [ ] What is wrong in F1 is corrected, and what is wrong with the instructions of the agents too. What the first run showed is corrected, but no run has shown yet that the corrections are enough
- [ ] The team finishes the whole user request. The first run did not
- [ ] The part is checked against its spec and our rules, with the skill `standards-and-spec-review`. So far only the guard, the commands, Git and the handing out of work have been read through
- [ ] The owner has tried it

## The first run

2026-12-30, with the simple harness and Qwen4, and the usual team for software. The user request was to correct how words are counted and to add `--longest`. It is run with `bun apps/orchestrator/practice/a-team.ts`.

**The user request was not finished.** The program of the model stopped answering while Task 2 was being tested, and it has not answered since. Why it stopped is not known.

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

## What is left

Run it again when the program of the model answers, with the simple harness and with Pi, and write here whether the team finishes.
