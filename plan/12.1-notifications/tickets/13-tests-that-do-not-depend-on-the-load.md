# 13: Tests that do not depend on the load

Feedback from the owner, 2026-12-28.

**What to build:** no test fails because the computer is busy.

**Blocked by:** Nothing

- [ ] A test waits for something that says that it is ready, and not for a specific time
- [ ] No test expects something to be done within a time of the real clock
- [ ] What prevents this from coming back is written down in the rules for tests
