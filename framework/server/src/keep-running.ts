import { readLines, type LogLine } from "@f1/core";
import type { LogFile } from "./log-file.ts";
import { followLog, hasLogVariable, marker, type FromSupervisor, type MarkedLine } from "./supervisor.ts";

/** The exit code with which F1 asks to be started again. */
export const restartCode = 75;
/** In milliseconds. How long the last lines of a server that has ended are waited for. They are there at once, unless a program that it started is still writing. */
const waitForLastLines = 2000;
/** What the server writes is a line of a plugin in JSON, which is longer than that line. */
const longestLine = 50_000;

/**
 * Runs F1 in a process of its own, and starts it again each time it ends with `restartCode`, which is how it gets a new version of its own code.
 * `stop` asks it to end, so that it can save everything first, and `ended` has the exit code when it has ended for good.
 */
export interface KeptRunning {
  readonly ended: Promise<number>;
  stop(): void;
}

/** With `log`, everything that F1 writes is also kept there, and F1 gets it back to show it. It is still written in the window. */
export function keepRunning(program: string, programArguments: readonly string[], log?: LogFile): KeptRunning {
  let running: Bun.Subprocess | undefined;
  let isStopping = false;

  function start(): Promise<number> {
    const command = [process.execPath, program, ...programArguments];
    // It learns from this connection that it is to stop. On Windows, a signal would end it at once.
    if (!log) return (running = Bun.spawn(command, { stdio: ["inherit", "inherit", "inherit"], ipc() {} })).exited;

    let isFollowed = false;
    const tell = (message: FromSupervisor) => void (child.exitCode === null && isFollowed && child.send(message));
    function keep(line: Omit<LogLine, "ts">) {
      (line.isError ? process.stderr : process.stdout).write(`${line.text}\n`);
      const text = Bun.stripANSI(line.text);
      if (text.trim() === "") return;
      const kept = { ts: Date.now(), ...line, text };
      log!.add(kept);
      tell({ op: "log", lines: [kept], isLatest: false });
    }
    function read(text: string, isError: boolean) {
      if (!text.startsWith(marker)) return keep({ source: "f1/app", isError, text });
      const marked = JSON.parse(text.slice(marker.length)) as MarkedLine;
      if (marked.op === "line") keep(marked.line);
      else process.stdout.write(`${marked.text}\n`);
    }
    const child = Bun.spawn(command, {
      env: { ...process.env, [hasLogVariable]: "1" },
      stdio: ["inherit", "pipe", "pipe"],
      ipc(message) {
        if (message !== followLog) return;
        isFollowed = true;
        tell({ op: "log", lines: log!.latest(), isLatest: true });
      },
    });
    running = child;
    const ended = Promise.all([child.stdout, child.stderr].map((stream, place) => readLines(stream, (text) => read(text, place === 1), longestLine)));
    return child.exited.then(async (code) => {
      await Promise.race([ended, Bun.sleep(waitForLastLines)]);
      return code;
    });
  }

  async function run(): Promise<number> {
    while (true) {
      const code = await start();
      if (code !== restartCode || isStopping) return code === restartCode ? 0 : code;
    }
  }

  return {
    ended: run(),
    stop() {
      isStopping = true;
      // It has ended already when Ctrl+C has reached both.
      if (running?.exitCode === null) running.send("stop");
    },
  };
}
