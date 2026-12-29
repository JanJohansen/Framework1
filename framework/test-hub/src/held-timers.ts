import { setSystemTime } from "bun:test";

/**
 * The timers of one length, which run when the test says so and not when the time has passed. A test then never depends on how fast the computer is. Get them
 * from `holdTimers` before what is tested sets them, and call `release` at the end:
 *
 *     const seconds = holdTimers(1000);
 *     ...
 *     seconds.pass();
 *
 * It holds only the timers of this process, and not those of a thread or of another program.
 */
export interface HeldTimers {
  /** How many are waiting now. An interval waits until it is cleared. */
  readonly waiting: number;
  /** Lets the time pass that they wait for, also on the clock, and runs those that were waiting. The clock then stands still until the next time. */
  pass(): void;
  /** Other timers of the same length are normal again, and so is the clock. Those that still wait never run. */
  release(): void;
}

/** Holds the timers and intervals that are set with exactly this many milliseconds. Use a length that nothing else has. */
export function holdTimers(milliseconds: number): HeldTimers {
  const held = new Map<object, { run: () => void; isRepeated: boolean }>();
  /** What was there before, which can be those of another length that are held. They are released in the opposite order. */
  const { setTimeout, setInterval, clearTimeout, clearInterval } = globalThis;
  const holding = (real: (...given: any[]) => unknown, isRepeated: boolean) => (run: (...given: unknown[]) => void, pause?: number, ...given: unknown[]) => {
    if (pause !== milliseconds) return real(run, pause, ...given);
    const timer = { ref: () => timer, unref: () => timer };
    held.set(timer, { run: () => run(...given), isRepeated });
    return timer;
  };
  const clearing = (real: (timer: any) => void) => (timer: any) => void (held.delete(timer) || real(timer));
  Object.assign(globalThis, { setTimeout: holding(setTimeout, false), setInterval: holding(setInterval, true), clearTimeout: clearing(clearTimeout), clearInterval: clearing(clearInterval) });
  return {
    get waiting() {
      return held.size;
    },
    pass() {
      setSystemTime(new Date(Date.now() + milliseconds));
      for (const [timer, { run, isRepeated }] of [...held]) {
        // One that ran before it can have cleared it.
        if (!held.has(timer)) continue;
        if (!isRepeated) held.delete(timer);
        run();
      }
    },
    release() {
      Object.assign(globalThis, { setTimeout, setInterval, clearTimeout, clearInterval });
      setSystemTime();
      held.clear();
    },
  };
}
