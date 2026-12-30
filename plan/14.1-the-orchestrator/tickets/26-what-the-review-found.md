# 26: What the review found

**What to build:** the faults that the review of part 14.1 found are corrected. It was made 2026-12-30 with the skill `standards-and-spec-review`, from the first commit of the part to `aae8583`.

**Blocked by:** None

## Faults to correct now

Each gets a test that fails first, where a test can see it.

- [ ] "Start again" on an agent that has a task leaves the task stuck, also after "Go on"
- [ ] A message to an agent lets it work on although its team is stopped, also when the tokens of the day are used
- [ ] "Stop all" and "Interrupt" do not reach an agent that is just being started
- [ ] An agent that is interrupted goes on by itself when a message was waiting for it
- [ ] Approving merges what was changed after the last report, which the difference does not show
- [ ] A task loses its work when "Each task has a folder of its own" is switched off while it is open
- [ ] The last tokens of each session are not counted, nor those of an agent that a person writes to without a task, nor those of a colleague of a colleague
- [ ] A tester is asked about at once when the developer before it had to be reminded
- [ ] A new user request goes before what has been begun
- [ ] Two tasks can be begun in a shared folder when a person moves them
- [ ] A task whose conflict is not solved cannot be moved
- [ ] A conflict counts as solved when only its first mark is gone
- [ ] A command that is removed from the list of a project can come back
- [ ] Other clients than the orchestrator can ask an agent for its entries
- [ ] What is being written is lost when a new version of F1 loads the page again, in six forms
- [ ] The page has its own number for how often a task can be sent back
- [ ] Ports without a description, and "follow" where the code subscribes

## For the owner to decide

They are in the [questions](../../questions.md#to-decide).

## Known, and not corrected

- **Two agents that get "Always allow this" at the same moment:** one of the two commands can be lost, and is then asked about again.
- **A program that an allowed command leaves running** is not ended when the command ends by itself.
- **A conflict without marks,** such as a file that one side has deleted, counts as solved although nobody has looked at it.
- **A question to a colleague whose harness is gone** waits until the harness is there again, or until the asker is stopped.
- **After a restart of F1, a colleague is asked in a new conversation.**
- **A colleague that fails halfway** gives the last thing that it said as its answer.
- **Three colours in the graph and the time line are fixed,** and belong to the refactor of the UI.
- **The code repeats itself,** above all in how numbered objects are made and saved, in five files, and in the start of the plugin servers.
