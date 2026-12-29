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

  /** Nobody waits for it, so a failure is only written down, and the values are saved with the next change. */
  function saveNow() {
    try {
      finish();
    } catch (error) {
      console.error("Some values could not be saved:", error);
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
