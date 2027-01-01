import { isDiskFull } from "./disk-full.ts";

/** In milliseconds. How long a changed value can wait before it is saved. */
const waitingTime = 5000;

/**
 * Saves values together every few seconds instead of one at a time, so that a value that changes often does not wear out the disk. `save` gets the
 * IDs of the objects that have changed.
 */
export interface LateSaving {
  changed(id: string): void;
  /** Saves what is waiting now. */
  finish(): void;
}

export function createLateSaving(save: (ids: string[]) => void): LateSaving {
  const waiting = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function finish() {
    clearTimeout(timer);
    timer = undefined;
    if (waiting.size === 0) return;
    save([...waiting]);
    waiting.clear();
  }

  /** Nobody waits for it, so a failure is only written down, and is tried again. Whoever has opened the Core DB is told about a full disk, and says it once. */
  function saveNow() {
    try {
      finish();
    } catch (error) {
      if (!isDiskFull(error)) console.error("Some values could not be saved:", error);
      timer = setTimeout(saveNow, waitingTime);
    }
  }

  return {
    changed(id) {
      waiting.add(id);
      timer ??= setTimeout(saveNow, waitingTime);
    },
    finish,
  };
}
