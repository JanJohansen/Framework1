import { isRecord, outputIn, parseAddress, type PlainRecord } from "@f1/protocol";

/**
 * Who subscribes to what at the hub. It only keeps the list and finds out who gets which part of a
 * change. The hub sends the messages, and calls `add`, then `markAnswered` when it has sent the current
 * data, and in the end `remove` or `removeAll`.
 */
export interface Subscriptions<Subscriber> {
  /** The subscriber gets events from now on, but no changes until it has been answered. */
  add(subscriber: Subscriber, address: string): void;
  /** The subscriber has the current data, and needs the changes that come after it. */
  markAnswered(subscriber: Subscriber, address: string): void;
  remove(subscriber: Subscriber, address: string): void;
  /** Returns the IDs of the objects it subscribed to. */
  removeAll(subscriber: Subscriber): string[];
  /** Every address that the subscriber subscribes to, queries included. */
  addressesOf(subscriber: Subscriber): string[];
  /** Whether anybody subscribes to the object or a part of it. */
  has(id: string): boolean;
  /** Those who subscribe to exactly this address. */
  subscribersOf(address: string): Subscriber[];
  /** The outputs of the object that somebody subscribes to by their own address. */
  outputsOf(id: string): Set<string>;
  /**
   * Calls `deliver` once for each subscriber that wants some of the change, with that part of it. Those who follow the whole object get `patch`, and
   * those who follow only parts of it get them from `patchForParts`.
   */
  distribute(id: string, patch: unknown, deliver: (subscriber: Subscriber, data: unknown) => void, patchForParts?: unknown): void;
  /** The same for an on-demand value, which only those get who subscribe to the output by its own address. */
  distributeOnDemand(id: string, output: string, value: unknown, deliver: (subscriber: Subscriber, data: unknown) => void): void;
}

interface Subscribed {
  path: string[];
  isAnswered: boolean;
}

export function createSubscriptions<Subscriber>(): Subscriptions<Subscriber> {
  /** For each object, what each subscriber wants, by address. */
  const objects = new Map<string, Map<Subscriber, Map<string, Subscribed>>>();

  function forget(id: string, subscriber: Subscriber): boolean {
    const subscribers = objects.get(id);
    const wasSubscribed = subscribers?.delete(subscriber) ?? false;
    if (subscribers?.size === 0) objects.delete(id);
    return wasSubscribed;
  }

  function distributeTo(
    id: string,
    patch: unknown,
    isIncluded: (path: string[]) => boolean,
    deliver: (subscriber: Subscriber, data: unknown) => void,
    patchForParts = patch,
  ) {
    for (const [subscriber, addresses] of objects.get(id) ?? []) {
      const paths = [...addresses.values()].filter(({ path, isAnswered }) => isAnswered && isIncluded(path)).map(({ path }) => path);
      const wanted = pickPaths(paths.some((path) => path.length === 0) ? patch : patchForParts, paths);
      if (wanted !== undefined) deliver(subscriber, wanted);
    }
  }

  return {
    add(subscriber, address) {
      const { id, path } = parseAddress(address);
      const subscribers = objects.getOrInsertComputed(id, () => new Map());
      subscribers.getOrInsertComputed(subscriber, () => new Map()).set(address, { path, isAnswered: false });
    },
    markAnswered(subscriber, address) {
      const subscribed = objects.get(parseAddress(address).id)?.get(subscriber)?.get(address);
      if (subscribed) subscribed.isAnswered = true;
    },
    remove(subscriber, address) {
      const { id } = parseAddress(address);
      const addresses = objects.get(id)?.get(subscriber);
      addresses?.delete(address);
      if (addresses?.size === 0) forget(id, subscriber);
    },
    removeAll(subscriber) {
      return [...objects.keys()].filter((id) => forget(id, subscriber));
    },
    addressesOf(subscriber) {
      return [...objects.values()].flatMap((subscribers) => [...(subscribers.get(subscriber)?.keys() ?? [])]);
    },
    has: (id) => objects.has(id),
    subscribersOf(address) {
      const subscribers = objects.get(parseAddress(address).id) ?? [];
      return [...subscribers].filter(([, addresses]) => addresses.has(address)).map(([subscriber]) => subscriber);
    },
    outputsOf(id) {
      const outputs = new Set<string>();
      for (const addresses of objects.get(id)?.values() ?? []) {
        for (const { path } of addresses.values()) {
          const output = outputIn(path);
          if (output !== undefined) outputs.add(output);
        }
      }
      return outputs;
    },
    distribute(id, patch, deliver, patchForParts) {
      distributeTo(id, patch, () => true, deliver, patchForParts);
    },
    distributeOnDemand(id, output, value, deliver) {
      distributeTo(id, { outputs: { [output]: value } }, (path) => outputIn(path) === output, deliver);
    },
  };
}

/**
 * The parts of a patch that lie on the paths, or `undefined` if there are none. A path that leads
 * into something the patch removes or replaces gets that whole removal or replacement.
 */
function pickPaths(patch: unknown, paths: string[][]): unknown {
  if (paths.length === 0) return undefined;
  if (!isRecord(patch) || paths.some((path) => path.length === 0)) return patch;
  const picked: PlainRecord = {};
  for (const [key, group] of Map.groupBy(paths, (path) => path[0]!)) {
    if (!Object.hasOwn(patch, key)) continue;
    const part = pickPaths(patch[key], group.map((path) => path.slice(1)));
    if (part !== undefined) picked[key] = part;
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
}
