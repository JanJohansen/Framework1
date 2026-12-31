/** Whether a tab can know that it is the only one that owns the objects of its browser. */
export const canOwnObjects: boolean = globalThis.navigator !== undefined && ("locks" in navigator || "BroadcastChannel" in globalThis);

/** The same for all plugins and all copies of the SDK on the page, since a tab that asks twice would wait for itself. */
const place = Symbol.for("f1.owning-tab");
const name = "f1.objects-of-browser";

/**
 * Finished when this tab is the one that may announce objects, which it then is until it is closed. All tabs of a browser are the same client, and F1 closes the connection of a tab when another
 * one announces something. Call it before a page announces an object, and only when there is something to announce. It is never finished when `canOwnObjects` is `false`.
 */
export function owningTab(): Promise<void> {
  const shared = globalThis as { [place]?: Promise<void> };
  return (shared[place] ??= new Promise((resolve) => {
    if (!canOwnObjects) return;
    // A page without HTTPS has no locks, so its tabs agree among themselves.
    if (!("locks" in navigator)) {
      const agreement = agreeWithTabs(new BroadcastChannel(name) as unknown as TabChannel);
      addEventListener("pagehide", agreement.leave);
      agreement.owns.then(resolve);
      return;
    }
    void navigator.locks.request(name, () => {
      resolve();
      // Until the page is closed.
      return new Promise<never>(() => {});
    });
  }));
}

/** In milliseconds. How long a tab waits for an answer before it takes over, and how long before it asks again when another one owns the objects. */
export const answerWithin = 1000;
export const askAgainAfter = 5000;

/** What the tabs need of a `BroadcastChannel`. */
export interface TabChannel {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}
type TabMessage = { readonly says: "ask" | "mine" | "free"; readonly from: number };

/**
 * Lets the tabs of a browser agree on one of them. A tab asks, and is the one when nobody answers. When several ask at the same time, it is the one with the lowest number. The others ask again, also
 * when the one has left without saying so. `owns` is finished when it is this one.
 */
export function agreeWithTabs(channel: TabChannel): { readonly owns: Promise<void>; leave(): void } {
  const [me] = crypto.getRandomValues(new Uint32Array(1)) as unknown as [number];
  const { promise: owns, resolve } = Promise.withResolvers<void>();
  let isOwner = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const say = (says: TabMessage["says"]) => channel.postMessage({ says, from: me } satisfies TabMessage);

  let isAsking = false;

  function ask() {
    clearTimeout(timer);
    isAsking = true;
    timer = setTimeout(() => {
      isAsking = false;
      isOwner = true;
      say("mine");
      resolve();
    }, answerWithin);
    say("ask");
  }
  function waitForOther() {
    clearTimeout(timer);
    isAsking = false;
    timer = setTimeout(ask, askAgainAfter);
  }
  channel.onmessage = ({ data }) => {
    const { says, from } = data as TabMessage;
    if (isOwner) return says === "ask" ? say("mine") : undefined;
    // The one with the higher number has not heard this one, if it was opened later.
    if (says === "ask" && from > me && isAsking) say("ask");
    if (says === "mine" || (says === "ask" && from < me)) waitForOther();
    if (says === "free") ask();
  };
  ask();
  return {
    owns,
    leave() {
      clearTimeout(timer);
      channel.onmessage = null;
      if (isOwner) say("free");
    },
  };
}
