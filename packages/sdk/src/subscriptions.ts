import { applyPatch, isRecord, outputIn, parseAddress, readPath, type F1Error, type PlainRecord } from "@f1/protocol";
import type { OutputEvent, ReplyHandler, Sender } from "./connection.ts";

/**
 * What an author gets from `subscribe`. Read `data` for the latest value, and use `onChange` to hear when
 * it changes, or `onEvent` when the address leads to an event. It lasts until `cancel` is called or its
 * scope is closed. If another part of the program already subscribes to the address, `data` is there at
 * once, and `onChange` is first called for the next change.
 */
export interface Subscription<Data, Missing = undefined> {
  /** Always the latest, until it is cancelled. `undefined` until it has arrived, and while it does not exist. */
  readonly data: Data | Missing;
  /** Waits for the first answer, also if the answer is that there is nothing yet. */
  readonly ready: Promise<void>;
  /** Called each time the data has changed, with `undefined` when it is gone. */
  onChange(listener: (data: Data | Missing) => void): void;
  /** Called once for each event, when the address leads to an output that is an event. */
  onEvent(listener: (event: OutputEvent) => void): void;
  /**
   * Called when events have been lost, because this program read them too slowly. They are missing between
   * the event before and the one after. Without a listener, it is written to the console.
   */
  onLost(listener: (count: number) => void): void;
  cancel(): void;
}

/** What the SDK itself also needs to know about a subscription to an address. */
export interface AddressSubscription extends Subscription<unknown> {
  /** Whether the first answer has arrived, also if it was that there is nothing yet. */
  readonly isAnswered: boolean;
  /** Called when that happens. Not called if it already has. */
  onAnswer(listener: () => void): void;
}

/** What one address is subscribed to with, however many subscriptions in the program use it. */
interface SharedSubscription {
  path: string[];
  data: unknown;
  /** Whether the hub has been asked. */
  requested: boolean;
  answered: boolean;
  ready: PromiseWithResolvers<void>;
  subscribers: Set<Subscriber>;
}

/** One call of `subscribe`. */
interface Subscriber {
  data: unknown;
  listeners: ((data: unknown) => void)[];
  eventListeners: ((event: OutputEvent) => void)[];
  lostListeners: ((count: number) => void)[];
  answerListeners: (() => void)[];
  waitsForReady: boolean;
}

/** The parts of one object that have arrived, and the addresses that lead into it. */
interface ObservedObject {
  data: unknown;
  shared: Map<string, SharedSubscription>;
}

export interface SubscriptionHost {
  decideLater(decide: (sender: Sender) => void): void;
  reportRefused(address: string, error: F1Error): void;
}

/**
 * All subscriptions in the program. It asks the hub once for each address, however many use it, keeps the
 * latest data, and shares out what `receivePatch`, `receiveEvent` and `receiveLost` are given.
 */
export interface Subscriptions {
  subscribe(address: string): AddressSubscription;
  receivePatch(id: string, patch: unknown): void;
  receiveEvent(address: string, event: OutputEvent): void;
  receiveLost(address: string, count: number): void;
  /** The hub has forgotten all of them. They keep their data until `renew` is called. */
  lost(): void;
  /** Asks the hub again for everything that is still used. */
  renew(): void;
  /** There will be no more answers. */
  end(reason: F1Error): void;
}

export function createSubscriptions(host: SubscriptionHost): Subscriptions {
  const objects = new Map<string, ObservedObject>();
  let hasEnded = false;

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
      requested: false,
      answered: false,
      ready: Promise.withResolvers(),
      subscribers: new Set(),
    };
    // Those who do not wait for `ready` hear about a refusal through reportRefused.
    shared.ready.promise.catch(() => {});
    object.shared.set(address, shared);
    decideLater(address, id, shared);
    return shared;
  }

  /**
   * Asks the hub or cancels, depending on whether anybody uses the subscription when the running code
   * has finished. Nothing is sent when one user has been replaced by another.
   */
  function decideLater(address: string, id: string, shared: SharedSubscription) {
    host.decideLater((sender) => {
      if (!isCurrent(address, id, shared)) return;
      if (shared.subscribers.size > 0) {
        if (!shared.requested) request(sender, address, id, shared);
        return;
      }
      forget(address, id);
      if (shared.requested) sender.send({ op: "unsubscribe", address });
      else shared.ready.resolve();
    });
  }

  function request(sender: Sender, address: string, id: string, shared: SharedSubscription) {
    shared.requested = true;
    const handler: ReplyHandler = {
      resolve(data) {
        const object = objects.get(id);
        if (object && isCurrent(address, id, shared)) {
          object.data = replacePart(object.data, shared.path, data);
          shared.answered = true;
          update([{ shared, data: viewOf(object.data, shared.path) }]);
          for (const subscriber of [...shared.subscribers]) for (const listener of subscriber.answerListeners) listener();
        }
        shared.ready.resolve();
      },
      reject(error) {
        // There is no connection now, and `renew` will ask again.
        if (error.code === "offline" && !hasEnded) {
          shared.requested = false;
          return;
        }
        if (isCurrent(address, id, shared)) forget(address, id);
        shared.ready.reject(error);
        const everybodyWaits = [...shared.subscribers].every((subscriber) => subscriber.waitsForReady);
        if (!everybodyWaits) host.reportRefused(address, error);
      },
    };
    sender.request({ op: "subscribe", address }, handler);
  }

  /** Returns whether there was anybody to tell. */
  function tellSubscribers<Data>(address: string, listenersOf: (subscriber: Subscriber) => ((data: Data) => void)[], data: Data): boolean {
    const shared = objects.get(parseAddress(address).id)?.shared.get(address);
    let isTold = false;
    for (const subscriber of [...(shared?.subscribers ?? [])]) {
      for (const listener of listenersOf(subscriber)) {
        if (!shared!.subscribers.has(subscriber)) continue;
        callListener(listener, data);
        isTold = true;
      }
    }
    return isTold;
  }

  function isCurrent(address: string, id: string, shared: SharedSubscription): boolean {
    return objects.get(id)?.shared.get(address) === shared;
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
      const subscriber: Subscriber = {
        data: shared.data,
        listeners: [],
        eventListeners: [],
        lostListeners: [],
        answerListeners: [],
        waitsForReady: false,
      };
      shared.subscribers.add(subscriber);

      return {
        get data() {
          return subscriber.data;
        },
        get ready() {
          subscriber.waitsForReady = true;
          return shared.ready.promise.then();
        },
        get isAnswered() {
          return shared.answered;
        },
        onAnswer(listener) {
          subscriber.answerListeners.push(listener);
        },
        onChange(listener) {
          subscriber.listeners.push(listener);
        },
        onEvent(listener) {
          subscriber.eventListeners.push(listener);
        },
        onLost(listener) {
          subscriber.lostListeners.push(listener);
        },
        cancel() {
          if (shared.subscribers.delete(subscriber) && shared.subscribers.size === 0) decideLater(address, id, shared);
        },
      };
    },

    receivePatch(id, patch) {
      const object = objects.get(id);
      if (!object) return;
      object.data = applyPatch(object.data, patch);
      const answered = [...object.shared.values()].filter((shared) => shared.answered);
      update(answered.map((shared) => ({ shared, data: viewOf(object.data, shared.path) })));
    },

    receiveEvent(address, event) {
      tellSubscribers(address, ({ eventListeners }) => eventListeners, event);
    },

    receiveLost(address, count) {
      if (tellSubscribers(address, ({ lostListeners }) => lostListeners, count)) return;
      console.warn(`${count} events of ${address} were lost, because this program read them too slowly`);
    },

    lost() {
      for (const { shared } of objects.values()) for (const subscription of shared.values()) subscription.requested = false;
    },

    renew() {
      for (const [id, { shared }] of objects) for (const [address, subscription] of shared) decideLater(address, id, subscription);
    },

    end(reason) {
      hasEnded = true;
      for (const { shared } of objects.values()) for (const { ready } of shared.values()) ready.reject(reason);
    },
  };
}

/** A mistake in one listener must not keep the change from the others. */
export function callListener<Data>(listener: (data: Data) => void, data: Data) {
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
  if (part === null) return without;
  return withOnDemandValues(applyPatch(without, nested(part)), data);
}

/**
 * A subscription to a whole object does not include its on-demand values. When it is answered, those that
 * another subscription in the program has received must not be lost.
 */
function withOnDemandValues(data: unknown, previous: unknown): unknown {
  let result = data;
  for (const [name, output] of onDemandOutputs(data)) {
    const received = readPath(previous, ["outputs", name]);
    if (!isRecord(received) || "value" in output) continue;
    const { value, ts } = received;
    result = applyPatch(result, { outputs: { [name]: { value, ts } } });
  }
  return result;
}

/** What a subscription to the path sees: on-demand values only when the path leads to that output. */
function viewOf(data: unknown, path: string[]): unknown {
  if (outputIn(path) !== undefined) return readPath(data, path);
  let visible = data;
  for (const [name, output] of onDemandOutputs(data)) {
    if ("value" in output || "ts" in output) visible = applyPatch(visible, { outputs: { [name]: { value: null, ts: null } } });
  }
  return readPath(visible, path);
}

function onDemandOutputs(data: unknown): [string, PlainRecord][] {
  const outputs = readPath(data, ["outputs"]);
  if (!isRecord(outputs)) return [];
  return Object.entries(outputs).filter((entry): entry is [string, PlainRecord] => isRecord(entry[1]) && entry[1].onDemand === true);
}
