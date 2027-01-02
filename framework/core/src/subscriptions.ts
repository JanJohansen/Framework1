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
  /** Everybody who subscribes to the object or a part of it, also those that it is hidden from. */
  subscribersTo(id: string): Subscriber[];
  /** The IDs of the objects and queries that the subscriber subscribes to. */
  idsOf(subscriber: Subscriber): string[];
  /** Hides an object from a subscriber that may not read it any more, or shows it again. It gets nothing of a hidden one, and its owner is asked for nothing on its behalf. */
  setHidden(subscriber: Subscriber, id: string, isHidden: boolean): void;
  isHidden(subscriber: Subscriber, id: string): boolean;
  /** Whether anybody subscribes to the object or a part of it. */
  has(id: string): boolean;
  /** Those who subscribe to exactly this address. */
  subscribersOf(address: string): Subscriber[];
  /** The outputs of the object that somebody subscribes to by their own address. */
  outputsOf(id: string): Set<string>;
  /**
   * Calls `deliver` once for each subscriber that wants some of the change, with that part of it. Those who follow the whole object get `patch`, and
   * those who follow only parts of it get them from `patchForParts`. With `only`, the others get nothing.
   */
  distribute(id: string, patch: unknown, deliver: (subscriber: Subscriber, data: unknown) => void, patchForParts?: unknown, only?: Subscriber): void;
  /** The same for an on-demand value, which only those get who subscribe to the output by its own address. */
  distributeOnDemand(id: string, output: string, value: unknown, deliver: (subscriber: Subscriber, data: unknown) => void, only?: Subscriber): void;
}

interface Subscribed {
  path: string[];
  isAnswered: boolean;
}

export function createSubscriptions<Subscriber>(): Subscriptions<Subscriber> {
  /** For each object, what each subscriber wants, by address. */
  const objects = new Map<string, Map<Subscriber, Map<string, Subscribed>>>();

  /** By the ID of the object. Empty as long as no role keeps anything from being read. */
  const hidden = new Map<string, Set<Subscriber>>();
  const isHidden = (subscriber: Subscriber, id: string) => hidden.size > 0 && hidden.get(id)?.has(subscriber) === true;

  function setHidden(subscriber: Subscriber, id: string, shallHide: boolean) {
    if (shallHide) return void hidden.getOrInsertComputed(id, () => new Set()).add(subscriber);
    const from = hidden.get(id);
    from?.delete(subscriber);
    if (from?.size === 0) hidden.delete(id);
  }

  function forget(id: string, subscriber: Subscriber): boolean {
    const subscribers = objects.get(id);
    const wasSubscribed = subscribers?.delete(subscriber) ?? false;
    setHidden(subscriber, id, false);
    if (subscribers?.size === 0) objects.delete(id);
    return wasSubscribed;
  }

  function distributeTo(
    id: string,
    patch: unknown,
    isIncluded: (path: string[]) => boolean,
    deliver: (subscriber: Subscriber, data: unknown) => void,
    patchForParts = patch,
    only?: Subscriber,
  ) {
    for (const [subscriber, addresses] of objects.get(id) ?? []) {
      if ((only !== undefined && subscriber !== only) || isHidden(subscriber, id)) continue;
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
    subscribersTo: (id) => [...(objects.get(id)?.keys() ?? [])],
    idsOf: (subscriber) => [...objects].filter(([, subscribers]) => subscribers.has(subscriber)).map(([id]) => id),
    setHidden,
    isHidden,
    has: (id) => objects.has(id),
    subscribersOf(address) {
      const { id } = parseAddress(address);
      return [...(objects.get(id) ?? [])].filter(([subscriber, addresses]) => addresses.has(address) && !isHidden(subscriber, id)).map(([subscriber]) => subscriber);
    },
    outputsOf(id) {
      const outputs = new Set<string>();
      for (const [subscriber, addresses] of objects.get(id) ?? []) {
        if (isHidden(subscriber, id)) continue;
        for (const { path } of addresses.values()) {
          const output = outputIn(path);
          if (output !== undefined) outputs.add(output);
        }
      }
      return outputs;
    },
    distribute(id, patch, deliver, patchForParts, only) {
      distributeTo(id, patch, () => true, deliver, patchForParts, only);
    },
    distributeOnDemand(id, output, value, deliver, only) {
      distributeTo(id, { outputs: { [output]: value } }, (path) => outputIn(path) === output, deliver, undefined, only);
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
