import { onBeforeUnmount } from "vue";

/** In milliseconds. Longer than the time between two steps when an arrow key is held down or pressed again and again. */
const pause = 400;

/**
 * Sends what the user has chosen when the user has stopped changing it, for a control that is moved in small steps with the arrow keys.
 * Each step calls `settle`. `flush` sends at once what is waiting, or in any case with `true`. What is still waiting is also sent when the
 * control goes away. Call it in `setup`.
 */
export function useSettled(send: () => void): { settle: () => void; flush: (always?: boolean) => void; isWaiting: () => boolean } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function flush(always = false) {
    const wasWaiting = timer !== undefined;
    clearTimeout(timer);
    timer = undefined;
    if (wasWaiting || always) send();
  }
  function settle() {
    clearTimeout(timer);
    timer = setTimeout(flush, pause);
  }
  onBeforeUnmount(() => flush());
  return { settle, flush, isWaiting: () => timer !== undefined };
}
