import type { LiveObject } from "@f1/sdk";

/** The one that comes with the app and needs no other program. */
const own = "simple-harness";

/**
 * The harness that a new agent begins with: the simple one, or the first by name that can be used when the simple one cannot. `types` are the harness types
 * that are online, by their IDs. Their order is that in which their plugins connected, so nothing follows from it.
 */
export function usualHarness(types: Readonly<Record<string, object>>): string {
  const usable = Object.entries(types).filter(([, type]) => (type as Partial<LiveObject>).outputs?.usable?.value === true).map(([id]) => id.split("/")[0]!).sort();
  return usable.includes(own) ? own : (usable[0] ?? own);
}
