/**
 * Keeps this program, and everything that it starts afterwards, to half of the processor and at a lower priority, so that the computer can be used meanwhile.
 * Call `leaveRoom` once, before anything else is started. The tests with a browser need it most, since Edge otherwise takes all that there is.
 */
import { dlopen } from "bun:ffi";
import { availableParallelism, constants, cpus, setPriority } from "node:os";

/**
 * A number of threads in the environment variable `F1_THREADS` is used instead of half of them. With `F1_THREADS=2`, the tests run as on a slow computer, which
 * shows whether one of them depends on how fast the computer is, and the computer can still be used meanwhile.
 */
const wantedThreads = Number(process.env.F1_THREADS) || Math.floor(cpus().length / 2);

export interface Room {
  /** Whether everything else on the computer goes first, also what is itself at a low priority. */
  isLowest?: boolean;
}

/** Returns how many threads of the processor may be used. If the computer refuses the limit, it says so, and the program goes on without it. */
export function leaveRoom({ isLowest = false }: Room = {}): number {
  const allowed = Math.max(2, wantedThreads);
  try {
    if (process.platform === "win32") limitOnWindows(allowed, isLowest);
    else limitOnLinux(allowed, isLowest);
    return allowed;
  } catch (error) {
    console.warn(`The processor could not be limited, so the computer may be slow meanwhile: ${error instanceof Error ? error.message : error}`);
    return availableParallelism();
  }
}

/** The programs that are started inherit both, and may not raise their priority again. */
function limitOnLinux(allowed: number, isLowest: boolean): void {
  setPriority(isLowest ? constants.priority.PRIORITY_LOW : constants.priority.PRIORITY_BELOW_NORMAL);
  const result = Bun.spawnSync(["taskset", "-a", "-p", "-c", `0-${allowed - 1}`, String(process.pid)], { stdout: "ignore", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim());
}

/**
 * With a job object, whose limits Windows holds for all programs in it. A priority that is only inherited is not enough, since Edge raises that of its own
 * processes. See https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_limit_information.
 */
function limitOnWindows(allowed: number, isLowest: boolean): void {
  const { symbols: windows } = dlopen("kernel32.dll", {
    CreateJobObjectW: { args: ["ptr", "ptr"], returns: "u64" },
    SetInformationJobObject: { args: ["u64", "i32", "ptr", "u32"], returns: "i32" },
    AssignProcessToJobObject: { args: ["u64", "u64"], returns: "i32" },
    GetCurrentProcess: { args: [], returns: "u64" },
  });
  const basicLimits = 2;
  const [limitAffinity, limitPriorityClass] = [0x10, 0x20];
  const [belowNormal, idle] = [0x4000, 0x40];
  // JOBOBJECT_BASIC_LIMIT_INFORMATION, as it is laid out in a 64-bit program.
  const limits = new DataView(new ArrayBuffer(64));
  limits.setUint32(16, limitAffinity | limitPriorityClass, true);
  // The first threads are used. On a processor with two for each core, whole cores are then left to others.
  limits.setBigUint64(48, (1n << BigInt(allowed)) - 1n, true);
  limits.setUint32(56, isLowest ? idle : belowNormal, true);

  // It is never closed, and is gone when the last program in it has ended.
  const job = windows.CreateJobObjectW(null, null);
  if (!job) throw new Error("Windows made no job object");
  if (!windows.SetInformationJobObject(job, basicLimits, new Uint8Array(limits.buffer), limits.byteLength)) throw new Error("Windows refused the limits of the job object");
  if (!windows.AssignProcessToJobObject(job, windows.GetCurrentProcess())) throw new Error("Windows did not put the program in the job object");
}
