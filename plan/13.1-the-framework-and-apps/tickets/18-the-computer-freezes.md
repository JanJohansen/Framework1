# 18: The computer freezes while tests run

The owner sees, 2026-12-30, that the computer is completely frozen for some time when some of the tests run. The cursor becomes sluggish, and the whole screen or Explorer can go blank white. The owner's idea is that Edge is too closely tied to the event system of Windows. It follows [ticket 17](17-gentler-browser-tests.md).

**What to build:** the cause is found, and the tests no longer do it.

**Blocked by:** A freeze that the probe has caught, or that the owner sees no more

## What is known

- **Windows has recorded that windows fail.** 2026-12-30, Brave hung at 16:59:18 and Explorer crashed at 17:00:22, in `Windows.UI.Xaml.dll`. The browser tests, the type checks and the pictures of Agents 1 ran right around the first.
- **It also happens without tests.** Of five such hangs and crashes since 2026-12-24, three have traces of tests within ten minutes, and two have none.
- **The freeze has not been measured yet.** With a probe that sends mouse movements of zero pixels and waits for the screen, the longest delays were:

| | Mouse | Screen |
| --- | --- | --- |
| No tests | 2 ms | 14 ms |
| Four browser parts | 9 ms | 15 ms |
| The same with GPU acceleration | 8 ms | 13 ms |
| Type check and seven groups of tests without `leaveRoom` | 17 ms | 17 ms |

- **All of `verify`:** no delay above 60 ms in the first 53 seconds of the part without a browser, tried twice. In 45 seconds of the browser part, the worst was 128 ms, before the mouse was measured.
- **Not the cause as far as seen:** too little processor, memory or disk. About 40 % of the processor and 32 GB of memory were free.
- **It also happens when no model is loaded** on the graphics card, as the owner has seen.
- **GPU acceleration in the test browser** makes no difference to the delays, and the tests took 21 seconds instead of 19. It stays off, since the tests would then also use the driver that draws the screen.

## What is suspected

- **The hidden windows of Edge.** `--headless=new` makes real windows on the desktop of the owner, which are hidden, up to 18 at once with two browsers. Windows tells Explorer and others about each.
- **The files of the tests** are in the folder for temporary files, which Windows Search indexes and the virus scanner reads. Both used the processor while the tests ran, and are outside of `leaveRoom`. Windows has a rule that leaves the folder out, and still at least 121,000 things in it were indexed, 4,300 of them in folders of F1. Nothing on `D:` was. 206 folders with 5.6 GB were left there by tests and prototypes.
- **The graphics card,** whose memory is nearly full while a local model is loaded. Less likely, since it also happens without one.
- **`bun run test` and the type check have no `leaveRoom`,** when they are run outside of `verify`.

## To do

- [x] The test browser is on a desktop of its own. In one part of the browser tests it had 9 windows on the desktop of the owner before, and none after
- [x] The files of tests are in `Framework1.tests` next to the repo, and each command removes its own. Those that were left in the old folder are deleted
- [x] `bun run test` leaves room too
- [x] A probe runs beside the tests, and writes what took 200 ms or longer to `slow-moments.txt` in `Framework1.tests`
- [x] The probe only watches. At first it sent mouse movements of zero pixels and asked the window in front, which a game can take for cheating. It found that window 0.3 to 0.4 seconds late ten times, 2026-12-30, while a game was running
- [ ] It has caught a freeze, and says what was slow
- [ ] The owner no longer sees it. So far so good: the owner has seen no lag or sluggishness since these changes, as said on 2026-12-30. That is less than a day, but `verify` ran several times in it, once while a game was running
