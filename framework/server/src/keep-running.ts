/** The exit code with which F1 asks to be started again. */
export const restartCode = 75;

/**
 * Runs F1 in a process of its own, and starts it again each time it ends with `restartCode`, which is how it gets a new version of its own code.
 * `stop` asks it to end, so that it can save everything first, and `ended` has the exit code when it has ended for good.
 */
export interface KeptRunning {
  readonly ended: Promise<number>;
  stop(): void;
}

export function keepRunning(program: string, programArguments: readonly string[]): KeptRunning {
  let running: Bun.Subprocess<"inherit", "inherit", "inherit"> | undefined;
  let isStopping = false;

  async function run(): Promise<number> {
    while (true) {
      // It learns from this connection that it is to stop. On Windows, a signal would end it at once.
      running = Bun.spawn([process.execPath, program, ...programArguments], { stdio: ["inherit", "inherit", "inherit"], ipc() {} });
      const code = await running.exited;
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
