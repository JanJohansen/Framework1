# 18: The computer freezes while tests run

The owner sees, 2026-12-30, that the computer is completely frozen for some time when some of the tests run. The cursor becomes sluggish, and the whole screen or Explorer can go blank white. The owner's idea is that Edge is too closely tied to the event system of Windows. It follows [ticket 17](17-gentler-browser-tests.md).

**What to build:** the cause is found, and the tests no longer do it.

**Blocked by:** The owner chooses what is tried first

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
- **GPU acceleration in the test browser** makes no difference to the delays, and the tests took 21 seconds instead of 19.

## What is suspected

- **The hidden windows of Edge.** `--headless=new` makes real windows on the desktop of the owner, up to 18 at once with two browsers. Windows tells Explorer and others about each. They can be put on a desktop of their own, which Windows has for this.
- **The files of the tests** are in the folder for temporary files, which Windows Search indexes and the virus scanner reads. Both used the processor while the tests ran, and are outside of `leaveRoom`. Many folders of tests are left there.
- **The graphics card,** whose memory is nearly full while a local model is loaded.
- **`bun run test` and the type check have no `leaveRoom`,** when they are run outside of `verify`.

## To do

- [ ] The probe runs in the background until a freeze has been caught, and says what was slow
- [ ] The test browser is on a desktop of its own
- [ ] The files of tests are in a folder that is not indexed, and those that are left behind are removed
- [ ] `bun run test` leaves room too
- [ ] The owner no longer sees it
