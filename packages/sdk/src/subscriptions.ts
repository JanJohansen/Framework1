import { applyPatch, isRecord, parseAddress, readPath, type F1Error } from "@f1/protocol";
import type { ReplyHandler } from "./connection.ts";

export interface Subscription<Data> {
  /** Always the latest, until it is cancelled. `undefined` until it has arrived, and while it does not exist. */
  readonly data: Data | undefined;
  /** Waits for the first answer, also if the answer is that there is nothing yet. */
  readonly ready: Promise<void>;
  /** Called each time the data has changed, with `undefined` when it is gone. */
  onChange(listener: (data: Data | undefined) => void): void;
  cancel(): void;
}

/** What one address is subscribed to with, however many subscriptions in the program use it. */
interface SharedSubscription {
  path: string[];
  data: unknown;
  answered: boolean;
  ready: PromiseWithResolvers<void>;
  subscribers: Set<Subscriber>;
}

/** One call of `subscribe`. */
interface Subscriber {
  data: unknown;
  listeners: ((data: unknown) => void)[];
  waitsForReady: boolean;
}

/** The parts of one object that have arrived, and the addresses that lead into it. */
interface ObservedObject {
  data: unknown;
  shared: Map<string, SharedSubscription>;
}

export interface SubscriptionHost {
  requestSubscribe(address: string, handler: ReplyHandler): void;
  sendUnsubscribe(address: string): void;
  reportRefused(address: string, error: F1Error): void;
}

export interface Subscriptions {
  subscribe(address: string): Subscription<unknown>;
  receivePatch(id: string, patch: unknown): void;
}

export function createSubscriptions(host: SubscriptionHost): Subscriptions {
  const objects = new Map<string, ObservedObject>();

  /** Everybody gets the new data before the first listener is called, since a listener can do anything. */
  function update(changed: { shared: SharedSubscription; data: unknown }[]) {
    const toTell: { shared: SharedSubscription; subscriber: Subscriber }[] = [];
    for (const { shared, data } of changed) {
      const isSame = isSameData(shared.data, data);
      shared.data = data;
      for (const subscriber of shared.subscribers) {
        subscriber.data = data;
        if (!isSame) toTell.push({ shared, subscriber });
      }
    }
    for (const { shared, subscriber } of toTell) {
      for (const listener of subscriber.listeners) {
        if (shared.subscribers.has(subscriber)) callListener(listener, subscriber.data);
      }
    }
  }

  function share(address: string, id: string, path: string[]): SharedSubscription {
    const object = objects.get(id) ?? { data: undefined, shared: new Map() };
    objects.set(id, object);
    const existing = object.shared.get(address);
    if (existing) return existing;

    const shared: SharedSubscription = {
      path,
      data: undefined,
      answered: false,
      ready: Promise.withResolvers(),
      subscribers: new Set(),
    };
    // Those who do not wait for `ready` hear about a refusal through reportRefused.
    shared.ready.promise.catch(() => {});
    object.shared.set(address, shared);
    host.requestSubscribe(address, {
      resolve(data) {
        if (object.shared.get(address) === shared) {
          object.data = replacePart(object.data, path, data);
          shared.answered = true;
          update([{ shared, data: readPath(object.data, path) }]);
        }
        shared.ready.resolve();
      },
      reject(error) {
        if (object.shared.get(address) === shared) forget(address, id);
        shared.ready.reject(error);
        const everybodyWaits = [...shared.subscribers].every((subscriber) => subscriber.waitsForReady);
        if (!everybodyWaits) host.reportRefused(address, error);
      },
    });
    return shared;
  }

  function forget(address: string, id: string) {
    const object = objects.get(id);
    object?.shared.delete(address);
    if (object?.shared.size === 0) objects.delete(id);
  }

  return {
    subscribe(address) {
      const { id, path } = parseAddress(address);
      const shared = share(address, id, path);
      const subscriber: Subscriber = { data: shared.data, listeners: [], waitsForReady: false };
      shared.subscribers.add(subscriber);

      return {
        get data() {
          return subscriber.data;
        },
        get ready() {
          subscriber.waitsForReady = true;
          return shared.ready.promise.then();
        },
        onChange(listener) {
          subscriber.listeners.push(listener);
        },
        cancel() {
          if (!shared.subscribers.delete(subscriber) || shared.subscribers.size > 0) return;
          if (objects.get(id)?.shared.get(address) !== shared) return;
          forget(address, id);
          host.sendUnsubscribe(address);
        },
      };
    },

    receivePatch(id, patch) {
      const object = objects.get(id);
      if (!object) return;
      object.data = applyPatch(object.data, patch);
      const answered = [...object.shared.values()].filter((shared) => shared.answered);
      update(answered.map((shared) => ({ shared, data: readPath(object.data, shared.path) })));
    },
  };
}

/** A mistake in one listener must not keep the change from the others. */
function callListener(listener: (data: unknown) => void, data: unknown) {
  try {
    listener(data);
  } catch (error) {
    console.error(error);
  }
}

/** Fast for data that a patch has left alone, because that is still the same object. */
function isSameData(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (Array.isArray(first) && Array.isArray(second)) {
    return first.length === second.length && first.every((item, index) => isSameData(item, second[index]));
  }
  if (!isRecord(first) || !isRecord(second)) return false;
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && isSameData(first[key], second[key]));
}

function replacePart(data: unknown, path: string[], part: unknown): unknown {
  const nested = (value: unknown) => path.reduceRight((inner, key) => ({ [key]: inner }), value);
  const without = readPath(data, path) === undefined ? data : applyPatch(data, nested(null));
  return part === null ? without : applyPatch(without, nested(part));
}
