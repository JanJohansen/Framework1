import { isRecord, parseAddress, type ObjectChange, type PlainRecord } from "@f1/protocol";

export interface Subscriptions<Subscriber> {
  add(subscriber: Subscriber, address: string): void;
  remove(subscriber: Subscriber, address: string): void;
  removeAll(subscriber: Subscriber): void;
  /** Calls `deliver` once for each subscriber that wants some of the change, with that part of it. */
  distribute(change: ObjectChange, deliver: (subscriber: Subscriber, data: unknown) => void): void;
}

export function createSubscriptions<Subscriber>(): Subscriptions<Subscriber> {
  /** For each object, the paths that each subscriber wants, by their address. */
  const objects = new Map<string, Map<Subscriber, Map<string, string[]>>>();

  function forget(id: string, subscriber: Subscriber) {
    const subscribers = objects.get(id);
    subscribers?.delete(subscriber);
    if (subscribers?.size === 0) objects.delete(id);
  }

  return {
    add(subscriber, address) {
      const { id, path } = parseAddress(address);
      const subscribers = objects.getOrInsertComputed(id, () => new Map());
      subscribers.getOrInsertComputed(subscriber, () => new Map()).set(address, path);
    },
    remove(subscriber, address) {
      const { id } = parseAddress(address);
      const paths = objects.get(id)?.get(subscriber);
      paths?.delete(address);
      if (paths?.size === 0) forget(id, subscriber);
    },
    removeAll(subscriber) {
      for (const id of [...objects.keys()]) forget(id, subscriber);
    },
    distribute({ id, data }, deliver) {
      for (const [subscriber, paths] of objects.get(id) ?? []) {
        const wanted = pickPaths(data, [...paths.values()]);
        if (wanted !== undefined) deliver(subscriber, wanted);
      }
    },
  };
}

/**
 * The parts of a patch that lie on the paths, or `undefined` if there are none. A path that leads
 * into something the patch removes or replaces gets that whole removal or replacement.
 */
function pickPaths(patch: unknown, paths: string[][]): unknown {
  if (!isRecord(patch) || paths.some((path) => path.length === 0)) return patch;
  const picked: PlainRecord = {};
  for (const [key, group] of Map.groupBy(paths, (path) => path[0]!)) {
    if (!Object.hasOwn(patch, key)) continue;
    const part = pickPaths(patch[key], group.map((path) => path.slice(1)));
    if (part !== undefined) picked[key] = part;
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
}
