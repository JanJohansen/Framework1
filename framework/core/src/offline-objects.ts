export interface OfflineObjectsOptions {
  /** How long an object can be without its owner before others see it, in milliseconds. */
  offlineAfter: number;
  /** How long it is then kept. */
  removedAfter: number;
  /** Tells everybody that the object is offline. */
  markOffline(id: string): Promise<void>;
  /** Removes the object, unless it is persistent. */
  remove(id: string): Promise<void>;
  /** Runs a step when it is its turn among the messages. */
  inOrder(step: () => Promise<void>): void;
}

/**
 * Decides when objects whose owner has gone are shown as offline, and when they are removed. The hub calls
 * `lost` when the connection that owns them has ended, and `returned` when an owner announces one again.
 */
export interface OfflineObjects {
  lost(ids: readonly string[]): void;
  returned(id: string): void;
  /** Nothing happens any longer. */
  stop(): void;
}

export function createOfflineObjects({ offlineAfter, removedAfter, markOffline, remove, inOrder }: OfflineObjectsOptions): OfflineObjects {
  /** Which loss each object is without an owner because of. It may have returned and been lost again since. */
  const lossOf = new Map<string, symbol>();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function later(delay: number, step: () => Promise<void>) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      inOrder(step);
    }, delay);
    timers.add(timer);
  }

  return {
    lost(ids) {
      if (ids.length === 0) return;
      const loss = Symbol();
      const stillLost = () => ids.filter((id) => lossOf.get(id) === loss);
      for (const id of ids) lossOf.set(id, loss);
      later(offlineAfter, async () => {
        for (const id of stillLost()) await markOffline(id);
        later(removedAfter, async () => {
          for (const id of stillLost()) {
            lossOf.delete(id);
            await remove(id);
          }
        });
      });
    },
    returned(id) {
      lossOf.delete(id);
    },
    stop() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}
