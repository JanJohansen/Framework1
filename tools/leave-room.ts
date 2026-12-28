/**
 * Keeps this program, and everything that it starts afterwards, to half of the processor and at a lower priority, so that the computer can be used meanwhile.
 * Call `leaveRoom` once, before anything else is started. The tests with a browser need it most, since Edge otherwise takes all that there is.
 */
import { availableParallelism, constants, cpus, setPriority } from "node:os";

/**
 * A number of threads in the environment variable `F1_THREADS` is used instead of half of them. With `F1_THREADS=2`, the tests run as on a slow computer, which
 * shows whether one of them depends on how fast the computer is, and the computer can still be used meanwhile.
 */
const wantedThreads = Number(process.env.F1_THREADS) || Math.floor(cpus().length / 2);

/** Returns how many threads of the processor may be used. If the computer refuses the limit, it says so, and the program goes on without it. */
export function leaveRoom(): number {
  // The programs that are started inherit both of them.
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  const allowed = Math.max(2, wantedThreads);
  const result = Bun.spawnSync(commandFor(allowed), { stdout: "ignore", stderr: "pipe", windowsHide: true });
  if (result.exitCode === 0) return allowed;
  console.warn(`The processor could not be limited, so the computer may be slow meanwhile: ${result.stderr.toString().trim()}`);
  return availableParallelism();
}

/** The first threads are used. On a processor with two for each core, whole cores are then left to others. */
function commandFor(allowed: number): string[] {
  if (process.platform !== "win32") return ["taskset", "-a", "-p", "-c", `0-${allowed - 1}`, String(process.pid)];
  const mask = (1n << BigInt(allowed)) - 1n;
  return ["powershell", "-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference = 'Stop'; (Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr]${mask}`];
}
