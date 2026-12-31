/** Whether a tab can know that it is the only one that owns the objects of its browser. A page without HTTPS cannot, and has no microphone or camera either. */
export const canOwnObjects: boolean = (globalThis as { isSecureContext?: boolean }).isSecureContext === true && globalThis.navigator !== undefined && "locks" in navigator;

/** The same for all plugins and all copies of the SDK on the page, since a tab that asks for the lock twice would wait for itself. */
const place = Symbol.for("f1.owning-tab");

/**
 * Finished when this tab is the one that may announce objects, which it then is until it is closed. All tabs of a browser are the same client, and F1 closes the connection of a tab when another
 * one announces something. Call it before a page announces an object, and only when there is something to announce. It is never finished when `canOwnObjects` is `false`.
 */
export function owningTab(): Promise<void> {
  const shared = globalThis as { [place]?: Promise<void> };
  return (shared[place] ??= new Promise((resolve) => {
    if (!canOwnObjects) return;
    void navigator.locks.request("f1.objects-of-browser", () => {
      resolve();
      // Until the page is closed.
      return new Promise<never>(() => {});
    });
  }));
}
