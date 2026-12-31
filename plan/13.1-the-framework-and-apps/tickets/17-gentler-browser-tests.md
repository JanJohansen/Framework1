# 17: Gentler browser tests

The owner found, 2026-12-29, that the browser tests make the computer sluggish. Edge undid the low priority that it was given: about a third of its processes ran at normal priority or above.

**What to build:** the tests keep their low priority also in Edge, and `verify` runs two browser parts at once instead of four.

**Blocked by:** Nothing

- [x] A program that the tests start cannot raise its priority again
- [x] `verify` runs two browser parts at once
- [x] Measured with four and with two, before and after
- [x] All tests still pass

**As built:** on Windows, `leaveRoom` puts the program in a job object, whose limits Windows holds for everything that is started in it. On Linux it is as before, since a program there may not raise its own priority.

**Measured** with the same 12 browser parts, while other programs used about 29 % of the processor by themselves:

| | Time | Processor, all programs | Edge at normal priority or above |
| --- | --- | --- | --- |
| Four at once, before | 43 s | 63 % | 36 % of the samples |
| Two at once, before | 49 s | 45 % | 37 % |
| Four at once, with the job object | 43 s | 66 % | None |
| Two at once, with the job object | 48 s | 44 % | None |

All of `verify` takes 233 seconds instead of 200.

A timer in another program was hardly late in any of them, so the numbers do not show the sluggishness itself. Whether it is gone is seen by the owner. If not, the graphics card is the next suspect, since the priority of a process does not decide what it uses there.

**Four at once again** since 2026-12-31. The owner believes that the sluggishness came from indexing and virus protection of the files of the tests, which are now [elsewhere](18-the-computer-freezes.md). The same 20 parts took 56 s with two at once, 42 s with four and 42 s with six, and the probe noted no slow moment. Half of the processor and the low priority stay. If the computer becomes sluggish again, this is the first thing to undo.
