import { applyPatch, parseAddress, readPath, type F1Error } from "@f1/protocol";
import type { ReplyHandler } from "./connection.ts";

export interface Subscription<Data> {
  /** Always the latest. `undefined` until it has arrived, and while it does not exist. */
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
  users: Set<{ listeners: ((data: unknown) => void)[] }>;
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

  function update(shared: SharedSubscription, data: unknown) {
    if (shared.data === data) return;
    shared.data = data;
    for (const user of [...shared.users]) {
      for (const listener of user.listeners) listener(data);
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
      users: new Set(),
    };
    // An author who does not wait for `ready` hears about errors in another way, so they are never unhandled.
    shared.ready.promise.catch(() => {});
    object.shared.set(address, shared);
    host.requestSubscribe(address, {
      resolve(data) {
        if (object.shared.get(address) === shared) {
          object.data = replacePart(object.data, path, data);
          shared.answered = true;
          update(shared, readPath(object.data, path));
        }
        shared.ready.resolve();
      },
      reject(error) {
        if (object.shared.get(address) === shared) forget(address, id);
        shared.ready.reject(error);
        host.reportRefused(address, error);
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
      const user = { listeners: [] as ((data: unknown) => void)[] };
      shared.users.add(user);

      return {
        get data() {
          return shared.data;
        },
        ready: shared.ready.promise,
        onChange(listener) {
          user.listeners.push(listener);
        },
        cancel() {
          if (!shared.users.delete(user) || shared.users.size > 0) return;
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
      for (const shared of [...object.shared.values()]) {
        if (shared.answered) update(shared, readPath(object.data, shared.path));
      }
    },
  };
}

function replacePart(data: unknown, path: string[], part: unknown): unknown {
  const nested = (value: unknown) => path.reduceRight((inner, key) => ({ [key]: inner }), value);
  const without = readPath(data, path) === undefined ? data : applyPatch(data, nested(null));
  return part === null ? without : applyPatch(without, nested(part));
}
