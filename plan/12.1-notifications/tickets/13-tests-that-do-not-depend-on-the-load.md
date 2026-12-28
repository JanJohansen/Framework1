# 13: Tests that do not depend on the load

Feedback from the owner, 2026-12-28.

**What to build:** no test fails because the computer is busy.

**Blocked by:** Nothing

- [x] A test waits for something that says that it is ready, and not for a specific time
- [x] No test expects something to be done within a time of the real clock
- [x] What prevents this from coming back is written down in the rules for tests

The last time everything ran on two threads, 2026-12-28, one browser test failed, since a click got lost when the page moved. That is corrected, and its part passes on two threads, but everything has not been run that way again. A test that still fails only under load is a bug of its own.
