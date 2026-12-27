# 01: Tests leave room for other work

**What to build:** the owner found, 2026-12-27, that the browser tests take all 20 threads of the processor, so that nothing else can be done on the computer.

**Blocked by:** None

- [x] The browser tests, `bun run verify` and `bun run pictures` use at most half of the processor, with everything that they start
- [x] They give way to other programs
- [x] Fewer browsers run at the same time
- [x] All tests still pass

**As built:** the limit is set on the program that starts the tests, and everything that it starts inherits it. Four browsers run at the same time in `verify` instead of six, and two in `test:browser` instead of three. It takes as long as before, about 160 seconds. A test in `verify` has 20 seconds instead of 5, since two of them ran out of time while the computer was busy.
