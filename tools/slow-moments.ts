/**
 * Writes down when the computer was slow for whoever uses it while tests run, to find out why it sometimes freezes. It is a small program of its own beside the tests:
 * it waits for the screen to be drawn, asks the taskbar whether it answers, and looks whether Windows says that the window in front hangs. What takes long is printed, and
 * added to `slow-moments.txt` in the folder of the test files. Only on Windows.
 *
 * It must never send input, or anything to the program that is used: that can be a game, whose protection against cheating takes it for a cheat.
 *
 * Call `noteSlowMoments` before `leaveRoom`, since it would otherwise have to wait for the processor as the tests do, and before `useTestFolder`.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { momentText } from "../framework/sdk/src/index.ts";
import { isRunning, testFiles } from "./test-folder.ts";

/** In milliseconds. From here on, somebody notices it. It took at most 17 with much running. */
const slowFrom = 200;
/** In milliseconds. The longest that a window is waited for. */
const answerLimit = 10_000;
/** In milliseconds, between two rounds. */
const pause = 50;

/** Starts it, and it ends with this command. A command inside another one, such as those of `verify`, starts none. */
export function noteSlowMoments(): void {
  if (process.platform !== "win32" || process.env.F1_TEST_RUN) return;
  const command = process.argv.slice(1).map((part) => part.split(/[\\/]/).at(-1)).join(" ");
  const running = Bun.spawn([process.execPath, import.meta.path, String(process.pid), command], { stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  running.unref();
  process.on("exit", () => running.kill());
}

/** Does each thing once, and returns a line for each that took long. */
export function findSlow(things: Record<string, () => void>, now: () => number = () => performance.now()): string[] {
  return Object.entries(things).flatMap(([name, act]) => {
    const startedAt = now();
    act();
    const time = Math.round(now() - startedAt);
    return time >= slowFrom ? [`${name} took ${time} ms`] : [];
  });
}

if (import.meta.main) {
  const [program, command] = process.argv.slice(2);
  const { things, hangingProgram, programInFront } = await lookAtWindows();
  mkdirSync(testFiles, { recursive: true });
  let hangingBefore: string | undefined;
  while (isRunning(Number(program))) {
    const slow = findSlow(things);
    const hanging = hangingProgram();
    if (hanging !== undefined && hanging !== hangingBefore) slow.push(`${hanging} does not answer`);
    hangingBefore = hanging;
    for (const what of slow) {
      const line = `${momentText(Date.now())} ${what}, with ${programInFront()} in front, during ${command}`;
      console.log(`SLOW ${line}`);
      appendFileSync(`${testFiles}/slow-moments.txt`, `${line}\n`);
    }
    Bun.sleepSync(pause);
  }
}

async function lookAtWindows() {
  const { dlopen, ptr } = await import("bun:ffi");
  const { symbols: user } = dlopen("user32.dll", {
    FindWindowW: { args: ["ptr", "ptr"], returns: "u64" },
    GetForegroundWindow: { args: [], returns: "u64" },
    GetWindowThreadProcessId: { args: ["u64", "ptr"], returns: "u32" },
    IsHungAppWindow: { args: ["u64"], returns: "i32" },
    SendMessageTimeoutW: { args: ["u64", "u32", "u64", "u64", "u32", "u32", "ptr"], returns: "u64" },
  });
  const { symbols: composer } = dlopen("dwmapi.dll", { DwmFlush: { args: [], returns: "i32" } });
  const taskbar = Uint16Array.from("Shell_TrayWnd\0", (letter) => letter.charCodeAt(0));
  const answer = new BigUint64Array(1);
  /** Such as `Code.exe`. Not the title of the window, which can say something private. */
  const programInFront = () => {
    const program = new Uint32Array(1);
    user.GetWindowThreadProcessId(user.GetForegroundWindow(), ptr(program));
    return /^"([^"]+)"/.exec(Bun.spawnSync(["tasklist", "/fi", `PID eq ${program[0]}`, "/fo", "csv", "/nh"]).stdout.toString().trim())?.[1] ?? "nothing";
  };
  return {
    programInFront,
    /** Windows says it by itself about a window that has not answered for five seconds. */
    hangingProgram: () => (user.IsHungAppWindow(user.GetForegroundWindow()) ? programInFront() : undefined),
    things: {
      "waking up": () => Bun.sleepSync(1),
      "the screen": () => void composer.DwmFlush(),
      // With a message that does nothing.
      "the taskbar": () => void user.SendMessageTimeoutW(user.FindWindowW(ptr(taskbar), null), 0, 0, 0, 0, answerLimit, ptr(answer)),
    },
  };
}
