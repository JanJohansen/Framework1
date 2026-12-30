/**
 * Writes down when the computer was slow for whoever uses it while tests run, to find out why it sometimes freezes. It is a small program of its own beside the tests:
 * it moves the mouse by nothing, waits for the screen to be drawn, and asks the taskbar and the window in front whether they answer. What takes long is printed, and
 * added to `slow-moments.txt` in the folder of the test files. Only on Windows.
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

/** Does each thing once, and returns a line for each that took long. A thing can return what tells more about it, which is only asked for then. */
export function findSlow(things: Record<string, () => void | (() => string)>, now: () => number = () => performance.now()): string[] {
  return Object.entries(things).flatMap(([name, act]) => {
    const startedAt = now();
    const tellMore = act();
    const time = Math.round(now() - startedAt);
    return time >= slowFrom ? [`${name}${tellMore ? ` (${tellMore()})` : ""} took ${time} ms`] : [];
  });
}

if (import.meta.main) {
  const [program, command] = process.argv.slice(2);
  const things = await thingsOfWindows();
  mkdirSync(testFiles, { recursive: true });
  while (isRunning(Number(program))) {
    for (const slow of findSlow(things)) {
      const line = `${momentText(Date.now())} ${slow}, during ${command}`;
      console.log(`SLOW ${line}`);
      appendFileSync(`${testFiles}/slow-moments.txt`, `${line}\n`);
    }
    Bun.sleepSync(pause);
  }
}

/** What the owner sees and uses, from what is nearest to Windows itself to a program. */
async function thingsOfWindows(): Promise<Record<string, () => void | (() => string)>> {
  const { dlopen, ptr } = await import("bun:ffi");
  const { symbols: user } = dlopen("user32.dll", {
    mouse_event: { args: ["u32", "i32", "i32", "u32", "u64"], returns: "void" },
    FindWindowW: { args: ["ptr", "ptr"], returns: "u64" },
    GetForegroundWindow: { args: [], returns: "u64" },
    GetWindowThreadProcessId: { args: ["u64", "ptr"], returns: "u32" },
    SendMessageTimeoutW: { args: ["u64", "u32", "u64", "u64", "u32", "u32", "ptr"], returns: "u64" },
  });
  const { symbols: composer } = dlopen("dwmapi.dll", { DwmFlush: { args: [], returns: "i32" } });
  const taskbar = Uint16Array.from("Shell_TrayWnd\0", (letter) => letter.charCodeAt(0));
  const answer = new BigUint64Array(1);
  const [movement, nothing] = [1, 0];
  /** With a message that does nothing. */
  const ask = (window: bigint | number) => void user.SendMessageTimeoutW(window, nothing, 0, 0, 0, answerLimit, ptr(answer));
  /** Such as `Code.exe`. Not the title of the window, which can say something private. */
  const programOf = (window: bigint | number) => {
    const program = new Uint32Array(1);
    user.GetWindowThreadProcessId(window, ptr(program));
    return /^"([^"]+)"/.exec(Bun.spawnSync(["tasklist", "/fi", `PID eq ${program[0]}`, "/fo", "csv", "/nh"]).stdout.toString().trim())?.[1] ?? "unknown";
  };
  return {
    "waking up": () => Bun.sleepSync(1),
    "the mouse": () => user.mouse_event(movement, 0, 0, 0, 0),
    "the screen": () => void composer.DwmFlush(),
    "the taskbar": () => ask(user.FindWindowW(ptr(taskbar), null)),
    "the window in front": () => {
      const window = user.GetForegroundWindow();
      ask(window);
      return () => programOf(window);
    },
  };
}
