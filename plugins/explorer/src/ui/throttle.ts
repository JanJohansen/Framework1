/**
 * Runs `run` once, `wait` milliseconds after the first of several requests, however many come in that time. It is for what
 * changes many times at once, such as objects that arrive one by one, so that the work is done once for each batch.
 */
export function throttle(run: () => void, wait: number): { request(): void; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    request() {
      timer ??= setTimeout(() => {
        timer = undefined;
        run();
      }, wait);
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
