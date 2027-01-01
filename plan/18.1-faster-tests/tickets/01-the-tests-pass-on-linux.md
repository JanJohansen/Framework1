# 01: The tests pass on Linux

**What to build:** the full suite runs on GitHub when somebody starts it by hand. It shows whether the tests pass there, and how long they take.

**Blocked by:** None

- [x] A workflow runs the type check, the tests and the browser tests on the standard Linux runner of GitHub
- [x] What fails only on Linux is corrected, or is written down with its reason
- [x] The output of a part that failed can be read on GitHub
- [x] The time is written in the spec

**What was found:** six tests without a browser failed, and no browser started.

- A command of an agent that was interrupted left what it had started behind, which kept its output open.
- The process of a plugin went on when F1 was killed. In Docker, it ended with the container.
- A short sound that was over before its receiver had connected was lost, on every system.
- A link that the fonts of Linux break into two lines was clicked between the lines, which was a mistake in the tests. So was a time that was sometimes the same as before.
