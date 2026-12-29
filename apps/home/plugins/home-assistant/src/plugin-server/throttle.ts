/**
 * Runs a step each time it is requested, but not more often than once in each period, and never twice at
 * the same time. Requests that come too early are carried out together when the period is over.
 */
export interface Throttle {
  request(): void;
}

/** The first period starts now. */
export function createThrottle(period: number, step: () => Promise<void>): Throttle {
  let lastStart = performance.now();
  let isRequested = false;
  let isBusy = false;

  async function run() {
    if (!isRequested || isBusy) return;
    isBusy = true;
    const early = lastStart + period - performance.now();
    if (early > 0) await new Promise<void>((resolve) => setTimeout(resolve, early));
    isRequested = false;
    lastStart = performance.now();
    await step();
    isBusy = false;
    void run();
  }

  return {
    request() {
      isRequested = true;
      void run();
    },
  };
}
